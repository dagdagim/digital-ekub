import { Injectable } from '@nestjs/common';
import {
  ActorType,
  EkubGroup,
  EkubRuleVersion,
  JoinSource,
  Membership,
  MembershipRole,
  MembershipStatus,
  Prisma,
} from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import {
  assertTransition,
  GROUP_TRANSITIONS,
  LIVE_MEMBERSHIP,
  MEMBERSHIP_TRANSITIONS,
  OPEN_APPLICATION,
} from '../domain/state-machines';
import { lockGroupRow } from './group-access';

export interface Actor {
  type: ActorType;
  id: string | null;
}

export interface JoinInput {
  group: EkubGroup;
  rules: EkubRuleVersion;
  userId: string;
  role?: MembershipRole;
  source: JoinSource;
  invitationId?: string;
  applicationId?: string;
  /** Agreement hash accepted while joining; joins as CONFIRMED when set. */
  confirmedHash?: string;
  actor: Actor;
}

/**
 * Membership changes before activation. Every method expects the caller to hold the group
 * row lock (`lockGroup`), which serialises capacity checks — concurrent joins for the last
 * slot cannot both succeed (EKB-10).
 */
@Injectable()
export class MembershipEngine {
  constructor(
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly outbox: OutboxService,
  ) {}

  async lockGroup(tx: Tx, groupId: string): Promise<{ group: EkubGroup; rules: EkubRuleVersion }> {
    await lockGroupRow(tx, groupId);
    const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: groupId } });
    const rules = await tx.ekubRuleVersion.findUniqueOrThrow({ where: { id: group.currentRuleVersionId! } });
    return { group, rules };
  }

  liveCount(tx: Tx, groupId: string): Promise<number> {
    return tx.membership.count({ where: { groupId, status: { in: LIVE_MEMBERSHIP } } });
  }

  async join(tx: Tx, input: JoinInput): Promise<Membership> {
    const { group, rules } = input;
    const existing = await tx.membership.findFirst({
      where: { groupId: group.id, userId: input.userId, status: { in: LIVE_MEMBERSHIP } },
      select: { id: true },
    });
    if (existing) throw new AppError('ALREADY_MEMBER');
    if ((await this.liveCount(tx, group.id)) >= rules.maxMembers) throw new AppError('GROUP_FULL');

    const now = this.clock.now();
    const confirmed = input.confirmedHash !== undefined;
    let membership: Membership;
    try {
      membership = await tx.membership.create({
        data: {
          groupId: group.id,
          userId: input.userId,
          role: input.role ?? 'MEMBER',
          status: confirmed ? 'CONFIRMED' : 'PENDING_CONFIRMATION',
          joinSource: input.source,
          invitationId: input.invitationId,
          applicationId: input.applicationId,
          ...(confirmed && {
            agreedRuleVersionId: rules.id,
            agreedAt: now,
            agreementHash: input.confirmedHash,
          }),
        },
      });
    } catch (err) {
      // uq_membership_live: a concurrent join for the same user slipped past the check.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppError('ALREADY_MEMBER');
      }
      throw err;
    }
    await this.event(tx, membership.id, 'JOINED', null, membership.status, input.actor, {
      source: input.source,
    });
    if (rules.payoutAllocationMethod === 'PREDETERMINED_ROTATION') {
      await this.assignJoinPosition(tx, group, rules, membership);
    }
    await tx.ekubGroup.update({
      where: { id: group.id },
      data: { memberCount: { increment: 1 }, version: { increment: 1 } },
    });
    await this.outbox.add(tx, {
      aggregateType: 'membership',
      aggregateId: membership.id,
      eventType: 'membership.joined',
      payload: { groupId: group.id, userId: input.userId, source: input.source },
    });
    await this.afterMembershipChange(tx, group.id);
    return membership;
  }

  /** PENDING_CONFIRMATION → CONFIRMED with the exact agreement the member accepted. */
  async confirm(
    tx: Tx,
    membership: Membership,
    rules: EkubRuleVersion,
    hash: string,
    actor: Actor,
  ): Promise<Membership> {
    if (hash !== rules.agreementHash)
      throw new AppError('AGREEMENT_HASH_MISMATCH', undefined, { currentHash: rules.agreementHash });
    if (membership.status === 'CONFIRMED' && membership.agreementHash === hash) return membership;
    if (membership.status !== 'PENDING_CONFIRMATION')
      throw new AppError('INVALID_GROUP_STATE', 'Membership cannot be confirmed now');
    assertTransition(MEMBERSHIP_TRANSITIONS, membership.status, 'CONFIRMED', 'membership');
    const position = await tx.payoutPosition.findUnique({
      where: { groupId_membershipId: { groupId: membership.groupId, membershipId: membership.id } },
    });
    const updated = await tx.membership.update({
      where: { id: membership.id },
      data: {
        status: 'CONFIRMED',
        agreedRuleVersionId: rules.id,
        agreedAt: this.clock.now(),
        agreementHash: hash,
        version: { increment: 1 },
      },
    });
    // The position at confirmation is what the member acknowledged (positions reset confirmations).
    await this.event(tx, membership.id, 'CONFIRMED', membership.status, 'CONFIRMED', actor, {
      agreementHash: hash,
      position: position?.position ?? null,
    });
    await this.outbox.add(tx, {
      aggregateType: 'membership',
      aggregateId: membership.id,
      eventType: 'membership.confirmed',
      payload: { groupId: membership.groupId, userId: membership.userId },
    });
    await this.afterMembershipChange(tx, membership.groupId);
    return updated;
  }

  /**
   * Rules or positions changed before activation: the members concerned (everyone when
   * `only` is left out) must accept again.
   */
  async resetConfirmations(
    tx: Tx,
    groupId: string,
    reason: string,
    actor: Actor,
    only?: string[],
  ): Promise<number> {
    if (only && !only.length) return 0;
    const confirmed = await tx.membership.findMany({
      where: { groupId, status: 'CONFIRMED', ...(only ? { id: { in: only } } : {}) },
    });
    for (const m of confirmed) {
      assertTransition(MEMBERSHIP_TRANSITIONS, m.status, 'PENDING_CONFIRMATION', 'membership');
      await tx.membership.update({
        where: { id: m.id },
        data: {
          status: 'PENDING_CONFIRMATION',
          agreementHash: null,
          agreedAt: null,
          version: { increment: 1 },
        },
      });
      await this.event(tx, m.id, 'CONFIRMATION_RESET', 'CONFIRMED', 'PENDING_CONFIRMATION', actor, {
        reason,
      });
    }
    if (confirmed.length) await this.afterMembershipChange(tx, groupId);
    return confirmed.length;
  }

  /** Member leaves or is removed before activation; capacity reopens. */
  async end(
    tx: Tx,
    membership: Membership,
    to: Extract<MembershipStatus, 'EXITED' | 'REMOVED'>,
    reason: string,
    actor: Actor,
  ): Promise<void> {
    assertTransition(MEMBERSHIP_TRANSITIONS, membership.status, to, 'membership');
    await tx.payoutPosition.deleteMany({ where: { membershipId: membership.id, lockedAt: null } });
    await tx.membership.update({
      where: { id: membership.id },
      data: {
        status: to,
        endedAt: this.clock.now(),
        endReason: reason.slice(0, 500),
        version: { increment: 1 },
      },
    });
    await tx.ekubGroup.update({
      where: { id: membership.groupId },
      data: { memberCount: { decrement: 1 }, version: { increment: 1 } },
    });
    await this.event(tx, membership.id, to, membership.status, to, actor, { reason });
    await this.outbox.add(tx, {
      aggregateType: 'membership',
      aggregateId: membership.id,
      eventType: to === 'EXITED' ? 'membership.exited' : 'membership.removed',
      payload: { groupId: membership.groupId, userId: membership.userId, reason },
    });
    await this.afterMembershipChange(tx, membership.groupId);
  }

  /**
   * Re-derives READY ⇄ RECRUITING and the waitlist after any membership change:
   * full ⇒ open applications wait; capacity reopened ⇒ the waitlist is offered first.
   */
  async afterMembershipChange(tx: Tx, groupId: string): Promise<void> {
    const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: groupId } });
    const rules = await tx.ekubRuleVersion.findUniqueOrThrow({ where: { id: group.currentRuleVersionId! } });
    const live = await tx.membership.findMany({
      where: { groupId, status: { in: LIVE_MEMBERSHIP } },
      select: { id: true, status: true, agreementHash: true },
    });
    const positions = await tx.payoutPosition.findMany({
      where: { groupId },
      select: { membershipId: true },
    });
    const positioned = new Set(positions.map((p) => p.membershipId));
    const full = live.length >= rules.maxMembers;
    const ready =
      full &&
      live.every(
        (m) => m.status === 'CONFIRMED' && m.agreementHash === rules.agreementHash && positioned.has(m.id),
      );

    if (group.status === 'RECRUITING' && ready) await this.setStatus(tx, group, 'READY');
    else if (group.status === 'READY' && !ready) await this.setStatus(tx, group, 'RECRUITING');

    if (full) {
      const open = await tx.membershipApplication.findMany({
        where: { groupId, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
        orderBy: { createdAt: 'asc' },
      });
      let next = await this.maxWaitlistPosition(tx, groupId);
      for (const app of open) {
        await tx.membershipApplication.update({
          where: { id: app.id },
          data: { status: 'WAITLISTED', waitlistPosition: ++next },
        });
      }
    } else {
      const free = rules.maxMembers - live.length;
      const waiting = await tx.membershipApplication.findMany({
        where: { groupId, status: 'WAITLISTED' },
        orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }],
        take: free,
      });
      for (const app of waiting) {
        await tx.membershipApplication.update({
          where: { id: app.id },
          data: { status: 'SUBMITTED', waitlistPosition: null },
        });
        await this.outbox.add(tx, {
          aggregateType: 'membership_application',
          aggregateId: app.id,
          eventType: 'membership.waitlist_offered',
          payload: { groupId, applicantId: app.applicantId },
        });
      }
    }
  }

  async setStatus(tx: Tx, group: EkubGroup, to: EkubGroup['status'], reason?: string): Promise<void> {
    assertTransition(GROUP_TRANSITIONS, group.status, to, 'group');
    const updated = await tx.ekubGroup.updateMany({
      where: { id: group.id, status: group.status },
      data: {
        status: to,
        version: { increment: 1 },
        ...(reason !== undefined && { statusReason: reason }),
        ...(to === 'CANCELLED' && { cancelledAt: this.clock.now() }),
        ...(to === 'ACTIVE' && !group.activatedAt && { activatedAt: this.clock.now() }),
      },
    });
    if (updated.count !== 1) throw new AppError('CONFLICT', 'Group changed concurrently');
    await this.outbox.add(tx, {
      aggregateType: 'group',
      aggregateId: group.id,
      eventType: `group.${to.toLowerCase()}`,
      payload: { from: group.status, to, reason: reason ?? null },
    });
  }

  async event(
    tx: Tx,
    membershipId: string,
    type: string,
    from: MembershipStatus | null,
    to: MembershipStatus | null,
    actor: Actor,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await tx.membershipEvent.create({
      data: {
        membershipId,
        type,
        fromStatus: from,
        toStatus: to,
        actorType: actor.type,
        actorId: actor.id,
        metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  /**
   * PREDETERMINED_ROTATION by join order: the lowest free position. In public groups the
   * organizer takes the highest free position (early positions carry the most default risk).
   */
  private async assignJoinPosition(
    tx: Tx,
    group: EkubGroup,
    rules: EkubRuleVersion,
    m: Membership,
  ): Promise<void> {
    const taken = new Set(
      (await tx.payoutPosition.findMany({ where: { groupId: group.id }, select: { position: true } })).map(
        (p) => p.position,
      ),
    );
    const free = Array.from({ length: rules.maxMembers }, (_, i) => i + 1).filter((p) => !taken.has(p));
    if (!free.length) return;
    const organizerLast =
      group.visibility === 'PUBLIC' &&
      m.role === 'ORGANIZER' &&
      !this.config.get('EKUB_ORGANIZER_EARLY_POSITION_ALLOWED');
    // The organizer is always the first to join (at creation), so this is the last position.
    const position = organizerLast ? free[free.length - 1]! : free[0]!;
    await tx.payoutPosition.create({
      data: { groupId: group.id, membershipId: m.id, position, method: rules.payoutAllocationMethod },
    });
  }

  private async maxWaitlistPosition(tx: Tx, groupId: string): Promise<number> {
    const agg = await tx.membershipApplication.aggregate({
      where: { groupId, status: 'WAITLISTED' },
      _max: { waitlistPosition: true },
    });
    return agg._max.waitlistPosition ?? 0;
  }
}

export const OPEN_APPLICATION_STATUSES = [...OPEN_APPLICATION];
