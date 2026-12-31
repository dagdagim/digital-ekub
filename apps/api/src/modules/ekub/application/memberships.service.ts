import { Injectable } from '@nestjs/common';
import { trustForUsers } from '../../../common/domain/trust';
import { Membership, MembershipRole } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { SystemSettings } from '../../administration/application/system-settings';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { maskPhone } from '../../../common/phone/phone-number';
import { addHours, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { effectiveGoal, goalColumns, goalProgress } from '../domain/goal';
import { LIVE_MEMBERSHIP, PRE_ACTIVATION, TERMINAL_GROUP } from '../domain/state-machines';
import { displayNameOf, GroupAccess } from './group-access';
import { savedBy } from './group-view';
import { Actor, MembershipEngine } from './membership-engine';

const ANNOUNCEMENTS_PER_DAY = 10;

export function membershipView(m: Membership, position: number | null) {
  return {
    id: m.id,
    groupId: m.groupId,
    role: m.role,
    status: m.status,
    joinSource: m.joinSource,
    position,
    agreedAt: m.agreedAt,
    agreementHash: m.agreementHash,
    createdAt: m.createdAt,
  };
}

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly access: GroupAccess,
    private readonly engine: MembershipEngine,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly settings: SystemSettings,
  ) {}

  /**
   * Goal Ekub: the member's own goal for their place in this Ekub (null clears it). Their
   * progress is then measured against it instead of the group's goal.
   */
  async setMyGoal(
    principal: Principal,
    groupId: string,
    input: { name: string; amount: string } | null,
    client: ClientInfo,
  ) {
    const goal = goalColumns(input);
    return this.prisma.inTransaction(async (tx) => {
      const { group, membership } = await this.access.member(groupId, principal.userId, {
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (TERMINAL_GROUP.includes(group.status)) throw new AppError('INVALID_GROUP_STATE');
      const updated = await tx.membership.update({ where: { id: membership.id }, data: goal });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.onBehalf?.proxyUserId ?? principal.userId,
        action: input ? 'membership.goal_set' : 'membership.goal_cleared',
        resourceType: 'membership',
        resourceId: membership.id,
        groupId,
        outcome: 'SUCCESS',
        changes: input ? { goalName: goal.goalName, goalAmount: input.amount } : {},
        ...clientAudit(client),
      });
      const target = effectiveGoal(updated, group);
      return target ? goalProgress(target, await savedBy(tx, membership.id)) : null;
    });
  }

  async confirm(principal: Principal, groupId: string, hash: string, client: ClientInfo) {
    const actor: Actor = { type: 'CUSTOMER', id: principal.userId };
    const signingRequired = await this.settings.get('agreements.signature_required');
    return this.prisma.inTransaction(async (tx) => {
      const { group, rules, membership } = await this.access.member(groupId, principal.userId, {
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (!['DRAFT', 'RECRUITING', 'READY'].includes(group.status)) throw new AppError('INVALID_GROUP_STATE');
      // When the platform requires signatures, confirming happens through signing, unless the
      // member already signed these exact rules (they confirm again after their place moved).
      if (signingRequired) {
        const signed = await tx.agreementSignature.findUnique({
          where: { membershipId_agreementHash: { membershipId: membership.id, agreementHash: hash } },
        });
        if (!signed) throw new AppError('SIGNATURE_REQUIRED');
      }
      const updated = await this.engine.confirm(tx, membership, rules, hash, actor);
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'membership.confirmed',
        resourceType: 'membership',
        resourceId: membership.id,
        groupId,
        outcome: 'SUCCESS',
        changes: { agreementHash: hash },
        ...clientAudit(client),
      });
      return membershipView(updated, await this.positionOf(tx, updated));
    });
  }

  async members(principal: Principal, groupId: string) {
    const { membership: me } = await this.access.member(groupId, principal.userId);
    const manager = me.role === 'ORGANIZER' || me.role === 'GROUP_ADMIN';
    const rows = await this.prisma.membership.findMany({
      where: { groupId, status: { in: [...LIVE_MEMBERSHIP, 'COMPLETED'] } },
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { phoneE164: true, profile: true } },
        payoutPositions: { select: { position: true } },
      },
    });
    const flagged = await this.prisma.contributionObligation.findMany({
      where: { groupId, OR: [{ status: { in: ['OVERDUE', 'DEFAULTED'] } }, { isLate: true }] },
      select: { membershipId: true, status: true },
    });
    const standing = (id: string) => {
      const mine = flagged.filter((o) => o.membershipId === id);
      if (mine.some((o) => o.status === 'DEFAULTED')) return 'DEFAULTED' as const;
      return mine.length ? ('LATE' as const) : ('GOOD' as const);
    };
    const trust = await trustForUsers(
      this.prisma,
      rows.map((m) => m.userId),
    );
    return rows.map((m) => ({
      membershipId: m.id,
      displayName: displayNameOf(m.user.profile),
      role: m.role,
      status: m.status,
      position: m.payoutPositions[0]?.position ?? null,
      joinedAt: m.createdAt,
      standing: standing(m.id),
      trust: trust.get(m.userId)!,
      // Members never see each other's numbers; managers see them masked (docs/11 §3).
      phoneMasked: manager && m.user.phoneE164 ? maskPhone(m.user.phoneE164) : null,
    }));
  }

  async changeRole(
    principal: Principal,
    groupId: string,
    membershipId: string,
    role: MembershipRole,
    client: ClientInfo,
  ) {
    return this.prisma.inTransaction(async (tx) => {
      const { membership: me } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      const target = await this.target(tx, groupId, membershipId);
      if (role === 'ORGANIZER' || target.role === 'ORGANIZER' || target.id === me.id) {
        throw new AppError('ROLE_CHANGE_NOT_ALLOWED', 'A group has exactly one organizer');
      }
      if (target.role === role) return membershipView(target, await this.positionOf(tx, target));
      const updated = await tx.membership.update({
        where: { id: target.id },
        data: { role, version: { increment: 1 } },
      });
      await this.engine.event(
        tx,
        target.id,
        'ROLE_CHANGED',
        target.status,
        target.status,
        {
          type: 'CUSTOMER',
          id: principal.userId,
        },
        { from: target.role, to: role },
      );
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'membership.role_changed',
        resourceType: 'membership',
        resourceId: target.id,
        groupId,
        outcome: 'SUCCESS',
        changes: { from: target.role, to: role },
        ...clientAudit(client),
      });
      return membershipView(updated, await this.positionOf(tx, updated));
    });
  }

  async remove(
    principal: Principal,
    groupId: string,
    membershipId: string,
    input: { reasonCode: string; note?: string },
    client: ClientInfo,
  ): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const { group, membership: me } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER', 'GROUP_ADMIN'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      const target = await this.target(tx, groupId, membershipId);
      if (target.role === 'ORGANIZER' || target.id === me.id) throw new AppError('REMOVAL_NOT_PERMITTED');
      if (me.role === 'GROUP_ADMIN' && target.role !== 'MEMBER') throw new AppError('FORBIDDEN');
      // After activation removal needs the substitution flow, disabled in v1 (docs/17 D-17).
      if (!PRE_ACTIVATION.includes(group.status)) throw new AppError('REMOVAL_NOT_PERMITTED');
      await this.engine.end(tx, target, 'REMOVED', input.reasonCode, {
        type: 'CUSTOMER',
        id: principal.userId,
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'membership.removed',
        resourceType: 'membership',
        resourceId: target.id,
        groupId,
        outcome: 'SUCCESS',
        reason: input.reasonCode,
        changes: input.note ? { note: input.note } : null,
        ...clientAudit(client),
      });
    });
  }

  async exit(principal: Principal, groupId: string, client: ClientInfo): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      const { group, membership } = await this.access.member(groupId, principal.userId, {
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (membership.role === 'ORGANIZER') {
        throw new AppError(
          'EXIT_NOT_PERMITTED_BY_POLICY',
          'The organizer cancels the group instead of leaving it',
        );
      }
      if (!PRE_ACTIVATION.includes(group.status)) throw new AppError('EXIT_NOT_PERMITTED_BY_POLICY');
      await this.engine.end(tx, membership, 'EXITED', 'MEMBER_EXIT', {
        type: 'CUSTOMER',
        id: principal.userId,
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'membership.exited',
        resourceType: 'membership',
        resourceId: membership.id,
        groupId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
    });
  }

  async announcements(principal: Principal, groupId: string, q: { limit: number; cursor?: string }) {
    await this.access.member(groupId, principal.userId);
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.announcement.findMany({
      where: { groupId, deletedAt: null, ...(after && { id: { lt: after.id } }) },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
      include: { author: { select: { profile: true } } },
    });
    return toPage(
      rows,
      q.limit,
      (a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        author: { displayName: displayNameOf(a.author.profile) },
        publishedAt: a.publishedAt,
      }),
      (a) => ({ id: a.id }),
    );
  }

  async postAnnouncement(
    principal: Principal,
    groupId: string,
    input: { title: string; body: string },
    client: ClientInfo,
  ) {
    return this.prisma.inTransaction(async (tx) => {
      const { group } = await this.access.member(groupId, principal.userId, {
        roles: ['ORGANIZER', 'GROUP_ADMIN'],
        statuses: LIVE_MEMBERSHIP,
        lock: tx,
      });
      if (group.status === 'CANCELLED') throw new AppError('INVALID_GROUP_STATE');
      const since = addHours(this.clock.now(), -24);
      const recent = await tx.announcement.count({ where: { groupId, publishedAt: { gte: since } } });
      if (recent >= ANNOUNCEMENTS_PER_DAY) throw new AppError('ANNOUNCEMENT_LIMIT_REACHED');
      const a = await tx.announcement.create({
        data: { groupId, authorId: principal.userId, title: input.title.trim(), body: input.body.trim() },
        include: { author: { select: { profile: true } } },
      });
      await this.outbox.add(tx, {
        aggregateType: 'group',
        aggregateId: groupId,
        eventType: 'group.announcement_posted',
        payload: { announcementId: a.id },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: principal.userId,
        action: 'ekub.announcement_posted',
        resourceType: 'announcement',
        resourceId: a.id,
        groupId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return {
        id: a.id,
        title: a.title,
        body: a.body,
        author: { displayName: displayNameOf(a.author.profile) },
        publishedAt: a.publishedAt,
      };
    });
  }

  private async target(tx: Tx, groupId: string, membershipId: string): Promise<Membership> {
    const target = await tx.membership.findFirst({
      where: { id: membershipId, groupId, status: { in: LIVE_MEMBERSHIP } },
    });
    if (!target) throw new AppError('NOT_FOUND');
    return target;
  }

  private async positionOf(tx: Tx, m: Membership): Promise<number | null> {
    const p = await tx.payoutPosition.findUnique({
      where: { groupId_membershipId: { groupId: m.groupId, membershipId: m.id } },
    });
    return p?.position ?? null;
  }
}
