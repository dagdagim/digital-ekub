import { Injectable, Logger } from '@nestjs/common';
import { ObligationStatus, Prisma, Round, RoundStatus } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addDays, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { lateFeeFor } from '../domain/round-plan';
import { rulesFromRow } from '../domain/rules';
import { addDaysToDate } from '../domain/schedule';
import {
  assertTransition,
  OBLIGATION_TRANSITIONS,
  PRE_ACTIVATION,
  ROUND_TRANSITIONS,
} from '../domain/state-machines';
import { displayNameOf, GroupAccess, lockGroupRow } from './group-access';
import { GroupsService } from './groups.service';
import { MembershipEngine } from './membership-engine';
import { RulesPolicy } from './rules-policy';
import { paymentState, stateCounts } from '../domain/payment-state';

const SETTLED_LIKE: ObligationStatus[] = ['SETTLED', 'WAIVED'];

const BATCH = 200;

/** One Ekub, or the Ekubs one member belongs to: what a read may open on the spot. */
export type DueScope = { groupId: string } | { userId: string };

function activeGroups(scope?: DueScope): Prisma.EkubGroupWhereInput {
  if (!scope) return { status: 'ACTIVE' };
  return 'groupId' in scope
    ? { status: 'ACTIVE', id: scope.groupId }
    : { status: 'ACTIVE', memberships: { some: { userId: scope.userId } } };
}
/** Pre-activation groups are cancelled this many days after their start date passes. */
export const STALE_GROUP_DAYS = 7;

@Injectable()
export class RoundsService {
  private readonly logger = new Logger('Rounds');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly access: GroupAccess,
    private readonly engine: MembershipEngine,
    private readonly groups: GroupsService,
    private readonly policy: RulesPolicy,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  // ---------------------------------------------------------------- reads

  async list(principal: Principal, groupId: string) {
    await this.access.member(groupId, principal.userId);
    await this.openDueNow({ groupId });
    const rounds = await this.prisma.round.findMany({
      where: { groupId },
      orderBy: { roundNumber: 'asc' },
      include: {
        recipient: { include: { user: { select: { profile: true } } } },
        ruleVersion: { select: { paymentsPerRound: true, frequency: true } },
      },
    });
    const counts = await this.prisma.contributionObligation.groupBy({
      by: ['roundId', 'status', 'installmentNumber'],
      where: { groupId },
      _count: { _all: true },
      _sum: { amountDue: true },
    });
    return rounds.map((r) =>
      this.roundView(
        r,
        counts.filter((c) => c.roundId === r.id),
      ),
    );
  }

  async get(principal: Principal, roundId: string) {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      include: {
        recipient: { include: { user: { select: { profile: true } } } },
        ruleVersion: { select: { paymentsPerRound: true, frequency: true } },
      },
    });
    if (!round) throw new AppError('NOT_FOUND');
    await this.access.member(round.groupId, principal.userId);
    const obligations = await this.prisma.contributionObligation.findMany({
      where: { roundId },
      include: { membership: { include: { user: { select: { profile: true } } } } },
      orderBy: [{ installmentNumber: 'asc' }, { createdAt: 'asc' }],
    });
    const counts = await this.prisma.contributionObligation.groupBy({
      by: ['roundId', 'status', 'installmentNumber'],
      where: { roundId },
      _count: { _all: true },
      _sum: { amountDue: true },
    });
    return {
      ...this.roundView(round, counts),
      // Amounts are uniform, so per-member status reveals no payment details (docs/05 §7).
      obligations: obligations.map((o) => ({
        membershipId: o.membershipId,
        displayName: displayNameOf(o.membership.user.profile),
        installmentNumber: o.installmentNumber,
        dueAt: o.dueAt,
        status: o.status,
        state: paymentState(o.status),
        isLate: o.isLate,
        settledAt: o.settledAt,
      })),
    };
  }

  private roundView(
    r: Round & {
      recipient: { id: string; user: { profile: Parameters<typeof displayNameOf>[0] } } | null;
      ruleVersion: { paymentsPerRound: number; frequency: string };
    },
    counts: Array<{
      status: ObligationStatus;
      installmentNumber: number;
      _count: { _all: number };
      _sum: { amountDue: bigint | null };
    }>,
  ) {
    // The latest of the round's payments that has opened ("week 2 of 4").
    const opened = counts.filter((c) => c.status !== 'SCHEDULED').map((c) => c.installmentNumber);
    const settled = counts.filter((c) => SETTLED_LIKE.includes(c.status));
    const collected = counts
      .filter((c) => c.status === 'SETTLED')
      .reduce((m, c) => m.add(Money.ofSantim(c._sum.amountDue ?? 0n)), Money.zero());
    return {
      id: r.id,
      roundNumber: r.roundNumber,
      status: r.status,
      paymentsPerRound: r.ruleVersion.paymentsPerRound,
      currentPayment: opened.length ? Math.max(...opened) : null,
      startsAt: r.startsAt,
      contributionDeadline: r.contributionDeadline,
      graceEndsAt: r.graceEndsAt,
      scheduledPayoutAt: r.scheduledPayoutAt,
      recipient: r.recipient
        ? { membershipId: r.recipient.id, displayName: displayNameOf(r.recipient.user.profile) }
        : null,
      expectedPool: Money.ofSantim(r.expectedPoolAmount).toJSON(),
      collected: collected.toJSON(),
      settledCount: settled.reduce((n, c) => n + c._count._all, 0),
      outstandingCount: counts
        .filter((c) => !SETTLED_LIKE.includes(c.status) && c.status !== 'CANCELLED')
        .reduce((n, c) => n + c._count._all, 0),
      states: stateCounts(counts.map((c) => ({ status: c.status, count: c._count._all }))),
    };
  }

  // ---------------------------------------------------------------- ticks

  /**
   * Opens what is already due for one Ekub, or for one member's Ekubs, as soon as someone looks,
   * instead of waiting for the daily job (on serverless hosting that job runs once a day). It
   * never fails the read: if opening fails here, the daily job still opens the round.
   */
  async openDueNow(scope: DueScope): Promise<void> {
    try {
      await this.openDueRounds(scope);
    } catch (e) {
      this.logger.warn(`Opening due rounds on read failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** SCHEDULED rounds whose start has passed begin collecting; their obligations become DUE. */
  async openDueRounds(scope?: DueScope): Promise<number> {
    const due = await this.prisma.round.findMany({
      where: { status: 'SCHEDULED', startsAt: { lte: this.clock.now() }, group: activeGroups(scope) },
      orderBy: [{ startsAt: 'asc' }, { roundNumber: 'asc' }],
      take: BATCH,
      select: { id: true, groupId: true },
    });
    let opened = 0;
    for (const r of due) {
      await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, r.groupId);
        const round = await tx.round.findUniqueOrThrow({
          where: { id: r.id },
          include: { group: { select: { status: true } } },
        });
        if (round.status !== 'SCHEDULED' || round.group.status !== 'ACTIVE') return;
        await this.roundTo(tx, round, 'COLLECTING', { openedAt: this.clock.now() });
        // The round's first payment opens now; later payments open on their own day.
        await tx.contributionObligation.updateMany({
          where: {
            roundId: round.id,
            status: 'SCHEDULED',
            OR: [{ opensAt: null }, { opensAt: { lte: this.clock.now() } }],
          },
          data: { status: 'DUE' },
        });
        await this.outbox.add(tx, {
          aggregateType: 'round',
          aggregateId: round.id,
          eventType: 'round.opened',
          payload: { groupId: round.groupId, roundNumber: round.roundNumber },
        });
        opened++;
      });
    }
    return opened + (await this.openDuePayments(scope));
  }

  /**
   * Rounds with several payments: each later payment becomes DUE on its own opening day, while
   * its round is collecting. Members hear about it like a round opening.
   */
  private async openDuePayments(scope?: DueScope): Promise<number> {
    const now = this.clock.now();
    const due = await this.prisma.contributionObligation.groupBy({
      by: ['roundId', 'groupId', 'installmentNumber'],
      where: {
        status: 'SCHEDULED',
        opensAt: { lte: now },
        round: { status: { in: ['COLLECTING', 'OVERDUE'] } },
        group: activeGroups(scope),
      },
      orderBy: [{ roundId: 'asc' }, { installmentNumber: 'asc' }],
      take: BATCH,
    });
    let opened = 0;
    for (const d of due) {
      await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, d.groupId);
        const round = await tx.round.findUniqueOrThrow({ where: { id: d.roundId } });
        if (round.status !== 'COLLECTING' && round.status !== 'OVERDUE') return;
        const moved = await tx.contributionObligation.updateMany({
          where: {
            roundId: d.roundId,
            installmentNumber: d.installmentNumber,
            status: 'SCHEDULED',
            opensAt: { lte: this.clock.now() },
          },
          data: { status: 'DUE' },
        });
        if (moved.count === 0) return;
        await this.outbox.add(tx, {
          aggregateType: 'round',
          aggregateId: round.id,
          eventType: 'round.payment_opened',
          payload: {
            groupId: round.groupId,
            roundNumber: round.roundNumber,
            installmentNumber: d.installmentNumber,
          },
        });
        opened++;
      });
    }
    return opened;
  }

  /**
   * Deadlines (docs/06 §4–§5): DUE past grace → OVERDUE with the late fee; OVERDUE past the
   * default window → DEFAULTED and the member SUSPENDED; rounds follow their obligations.
   * Suspended groups and rounds are skipped.
   */
  async evaluateDeadlines(): Promise<{ overdue: number; defaulted: number; rounds: number }> {
    const now = this.clock.now();
    const result = { overdue: 0, defaulted: 0, rounds: 0 };

    const late = await this.prisma.contributionObligation.findMany({
      where: {
        status: 'DUE',
        graceEndsAt: { lte: now },
        group: { status: 'ACTIVE' },
        round: { status: { in: ['COLLECTING', 'OVERDUE'] } },
      },
      take: BATCH,
      select: { id: true, groupId: true },
    });
    for (const o of late) {
      await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, o.groupId);
        const ob = await tx.contributionObligation.findUniqueOrThrow({
          where: { id: o.id },
          include: { round: { include: { ruleVersion: true } } },
        });
        if (ob.status !== 'DUE') return;
        assertTransition(OBLIGATION_TRANSITIONS, ob.status, 'OVERDUE', 'obligation');
        const fee = lateFeeFor(rulesFromRow(ob.round.ruleVersion), ob.amountDue);
        await tx.contributionObligation.update({
          where: { id: ob.id },
          data: { status: 'OVERDUE', isLate: true, lateFeeDue: fee, version: { increment: 1 } },
        });
        await this.outbox.add(tx, {
          aggregateType: 'obligation',
          aggregateId: ob.id,
          eventType: 'obligation.overdue',
          payload: {
            groupId: ob.groupId,
            roundId: ob.roundId,
            membershipId: ob.membershipId,
            lateFee: Money.ofSantim(fee).toJSON(),
          },
        });
        result.overdue++;
      });
    }

    const overdue = await this.prisma.contributionObligation.findMany({
      where: { status: 'OVERDUE', group: { status: 'ACTIVE' } },
      take: BATCH * 5,
      select: {
        id: true,
        groupId: true,
        graceEndsAt: true,
        round: { select: { ruleVersion: { select: { defaultAfterDays: true } } } },
      },
    });
    for (const o of overdue.filter(
      (x) => addDays(x.graceEndsAt, x.round.ruleVersion.defaultAfterDays) <= now,
    )) {
      await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, o.groupId);
        const ob = await tx.contributionObligation.findUniqueOrThrow({
          where: { id: o.id },
          include: { membership: true },
        });
        if (ob.status !== 'OVERDUE') return;
        assertTransition(OBLIGATION_TRANSITIONS, ob.status, 'DEFAULTED', 'obligation');
        await tx.contributionObligation.update({
          where: { id: ob.id },
          data: { status: 'DEFAULTED', statusReason: 'DEFAULT_WINDOW_ELAPSED', version: { increment: 1 } },
        });
        if (ob.membership.status === 'ACTIVE') {
          await tx.membership.update({
            where: { id: ob.membershipId },
            data: { status: 'SUSPENDED', version: { increment: 1 } },
          });
          await this.engine.event(
            tx,
            ob.membershipId,
            'SUSPENDED',
            'ACTIVE',
            'SUSPENDED',
            { type: 'SYSTEM', id: null },
            {
              reason: 'CONTRIBUTION_DEFAULTED',
              obligationId: ob.id,
            },
          );
        }
        await this.outbox.add(tx, {
          aggregateType: 'obligation',
          aggregateId: ob.id,
          eventType: 'obligation.defaulted',
          payload: { groupId: ob.groupId, roundId: ob.roundId, membershipId: ob.membershipId },
        });
        await this.audit.record(tx, {
          actorType: 'SYSTEM',
          actorId: null,
          action: 'obligation.defaulted',
          resourceType: 'contribution_obligation',
          resourceId: ob.id,
          groupId: ob.groupId,
          outcome: 'SUCCESS',
        });
        result.defaulted++;
      });
    }

    const open = await this.prisma.round.findMany({
      where: { status: { in: ['COLLECTING', 'OVERDUE'] }, group: { status: 'ACTIVE' } },
      take: BATCH,
      select: { id: true, groupId: true },
    });
    for (const r of open) {
      const changed = await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, r.groupId);
        const round = await tx.round.findUniqueOrThrow({ where: { id: r.id } });
        const unsettled = await tx.contributionObligation.count({
          where: { roundId: round.id, status: { notIn: [...SETTLED_LIKE, 'CANCELLED'] } },
        });
        if (unsettled === 0) {
          await this.roundTo(tx, round, 'COLLECTION_COMPLETE', { collectionCompletedAt: this.clock.now() });
          await this.outbox.add(tx, {
            aggregateType: 'round',
            aggregateId: round.id,
            eventType: 'round.collection_complete',
            payload: { groupId: round.groupId, roundNumber: round.roundNumber },
          });
          return true;
        }
        if (round.status === 'COLLECTING' && round.graceEndsAt <= now) {
          await this.roundTo(tx, round, 'OVERDUE', {
            statusReason: `${unsettled} contributions outstanding`,
          });
          return true;
        }
        return false;
      });
      if (changed) result.rounds++;
    }
    return result;
  }

  /** Pre-activation groups whose start date is long gone are cancelled (docs/06 §2). */
  async cancelStaleGroups(): Promise<number> {
    const cutoff = addDaysToDate(this.policy.today(), -STALE_GROUP_DAYS);
    const stale = await this.prisma.ekubGroup.findMany({
      where: {
        status: { in: PRE_ACTIVATION },
        currentRuleVersion: { startDate: { lt: new Date(`${cutoff}T00:00:00Z`) } },
      },
      take: BATCH,
      select: { id: true },
    });
    for (const g of stale) {
      await this.prisma.inTransaction(async (tx) => {
        await lockGroupRow(tx, g.id);
        const group = await tx.ekubGroup.findUniqueOrThrow({ where: { id: g.id } });
        if (!PRE_ACTIVATION.includes(group.status)) return;
        await this.groups.cancelInTx(tx, group, 'START_DATE_PASSED', { type: 'SYSTEM', id: null });
        await this.audit.record(tx, {
          actorType: 'SYSTEM',
          actorId: null,
          action: 'ekub.cancelled',
          resourceType: 'ekub_group',
          resourceId: group.id,
          groupId: group.id,
          outcome: 'SUCCESS',
          reason: 'START_DATE_PASSED',
        });
      });
    }
    if (stale.length) this.logger.log({ count: stale.length }, 'cancelled stale groups');
    return stale.length;
  }

  /**
   * Called right after an obligation settles (inside the same transaction, group row locked):
   * the round's collection completes as soon as nothing is outstanding.
   */
  async completeCollectionIfSettled(tx: Tx, roundId: string): Promise<boolean> {
    const round = await tx.round.findUniqueOrThrow({ where: { id: roundId } });
    if (round.status !== 'COLLECTING' && round.status !== 'OVERDUE') return false;
    const unsettled = await tx.contributionObligation.count({
      where: { roundId, status: { notIn: [...SETTLED_LIKE, 'CANCELLED'] } },
    });
    if (unsettled > 0) return false;
    await this.roundTo(tx, round, 'COLLECTION_COMPLETE', { collectionCompletedAt: this.clock.now() });
    await this.outbox.add(tx, {
      aggregateType: 'round',
      aggregateId: round.id,
      eventType: 'round.collection_complete',
      payload: { groupId: round.groupId, roundNumber: round.roundNumber },
    });
    return true;
  }

  async roundTo(
    tx: Tx,
    round: Round,
    to: RoundStatus,
    data: {
      openedAt?: Date;
      collectionCompletedAt?: Date;
      completedAt?: Date | null;
      statusReason?: string | null;
      payoutAmount?: bigint;
    } = {},
  ) {
    assertTransition(ROUND_TRANSITIONS, round.status, to, 'round');
    const updated = await tx.round.updateMany({
      where: { id: round.id, status: round.status },
      data: { status: to, ...data, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new AppError('CONFLICT', 'Round changed concurrently');
  }
}
