import { Injectable, Logger } from '@nestjs/common';
import { EkubGroup, EkubRuleVersion, LedgerAccountType, Prisma } from '@prisma/client';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { expectedPool, scheduleRulesOf } from '../domain/round-plan';
import { rulesFromRow } from '../domain/rules';
import { computeSchedule, scheduleViolation } from '../domain/schedule';
import { LIVE_MEMBERSHIP } from '../domain/state-machines';
import { GroupAccess } from './group-access';
import { GroupViews } from './group-view';
import { ReferralsService } from './referrals.service';
import { MembershipEngine } from './membership-engine';
import { RulesPolicy } from './rules-policy';

export type ActivationCheck =
  | 'GROUP_STATUS'
  | 'MEMBER_COUNT'
  | 'ALL_CONFIRMED'
  | 'POSITIONS_COMPLETE'
  | 'MEMBERS_KYC'
  | 'MEMBERS_ACTIVE'
  | 'START_DATE'
  | 'PAYOUT_ACCOUNTS';

const MAX_ATTEMPTS = 3;

@Injectable()
export class ActivationService {
  private readonly logger = new Logger('Activation');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly access: GroupAccess,
    private readonly views: GroupViews,
    private readonly engine: MembershipEngine,
    private readonly policy: RulesPolicy,
    private readonly audit: AuditService,
    private readonly referrals: ReferralsService,
  ) {}

  /**
   * Activation (docs/05 §4, docs/06 §2): SERIALIZABLE so no join, exit, confirmation or rules
   * edit can interleave; retried on serialization failure. Creates every round and obligation
   * from the frozen rules in one transaction.
   */
  async activate(principal: Principal, groupId: string, client: ClientInfo) {
    return this.serializable((tx) => this.activateInTx(tx, principal, groupId, client), groupId);
  }

  /** Staff start a company-run Ekub once it is full and every member has confirmed. */
  async activateManaged(staff: Principal, groupId: string, client: ClientInfo): Promise<void> {
    await this.serializable(async (tx) => {
      const { group, rules } = await this.engine.lockGroup(tx, groupId);
      if (!group.managedByPlatform) throw new AppError('NOT_FOUND');
      await this.run(tx, group, rules, { type: 'STAFF', id: staff.userId }, client);
    }, groupId);
  }

  private async serializable<T>(fn: (tx: Tx) => Promise<T>, groupId: string): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.inTransaction(fn, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeoutMs: 30_000,
        });
      } catch (e) {
        const retryable = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2034';
        if (!retryable || attempt >= MAX_ATTEMPTS) throw e;
        this.logger.warn({ groupId, attempt }, 'activation serialization conflict, retrying');
      }
    }
  }

  async checks(tx: Tx, group: EkubGroup, rules: EkubRuleVersion): Promise<ActivationCheck[]> {
    const failed: ActivationCheck[] = [];
    if (group.status === 'ACTIVE' || group.status === 'SUSPENDED') throw new AppError('GROUP_ALREADY_ACTIVE');
    if (group.status !== 'READY' && group.status !== 'RECRUITING') failed.push('GROUP_STATUS');
    const live = await tx.membership.findMany({
      where: { groupId: group.id, status: { in: LIVE_MEMBERSHIP } },
      include: {
        user: { select: { status: true, kycLevel: true } },
        payoutPositions: { select: { position: true } },
      },
    });
    if (live.length !== rules.maxMembers) failed.push('MEMBER_COUNT');
    if (live.some((m) => m.status !== 'CONFIRMED' || m.agreementHash !== rules.agreementHash))
      failed.push('ALL_CONFIRMED');
    const positions = live.map((m) => m.payoutPositions[0]?.position);
    // Every live member holds a distinct position in 1..N (the member count is its own check).
    const complete =
      positions.every((p) => p !== undefined && p >= 1 && p <= rules.numberOfRounds) &&
      new Set(positions).size === live.length;
    if (!complete) failed.push('POSITIONS_COMPLETE');
    if (live.some((m) => !kycAtLeast(m.user.kycLevel, rules.minKycLevel))) failed.push('MEMBERS_KYC');
    if (live.some((m) => m.user.status !== 'ACTIVE')) failed.push('MEMBERS_ACTIVE');
    if (rules.startDate.toISOString().slice(0, 10) < this.policy.today()) failed.push('START_DATE');
    if (group.operatingMode !== 'TRACKING') {
      const withAccount = await tx.payoutAccount.findMany({
        where: { userId: { in: live.map((m) => m.userId) }, status: 'ACTIVE' },
        select: { userId: true },
        distinct: ['userId'],
      });
      if (withAccount.length !== live.length) failed.push('PAYOUT_ACCOUNTS');
    }
    return failed;
  }

  private async activateInTx(tx: Tx, principal: Principal, groupId: string, client: ClientInfo) {
    const { group, rules, membership } = await this.access.member(groupId, principal.userId, {
      roles: ['ORGANIZER'],
      statuses: LIVE_MEMBERSHIP,
      lock: tx,
    });
    await this.run(tx, group, rules, { type: 'CUSTOMER', id: principal.userId }, client);
    const fresh = await tx.ekubGroup.findUniqueOrThrow({ where: { id: groupId } });
    const freshRules = await tx.ekubRuleVersion.findUniqueOrThrow({ where: { id: rules.id } });
    const me = await tx.membership.findUniqueOrThrow({ where: { id: membership.id } });
    const rounds = await tx.round.findMany({ where: { groupId }, orderBy: { roundNumber: 'asc' } });
    return {
      ...(await this.views.memberView(fresh, freshRules, me, tx)),
      rounds: rounds.map((r) => ({
        id: r.id,
        roundNumber: r.roundNumber,
        status: r.status,
        startsAt: r.startsAt,
        contributionDeadline: r.contributionDeadline,
        scheduledPayoutAt: r.scheduledPayoutAt,
        recipientMembershipId: r.recipientMembershipId,
      })),
    };
  }

  /** Checks, rounds and obligations, rules locked, members active, ledger accounts. */
  private async run(
    tx: Tx,
    group: EkubGroup,
    rules: EkubRuleVersion,
    actor: { type: 'CUSTOMER' | 'STAFF'; id: string },
    client: ClientInfo,
  ): Promise<void> {
    const now = this.clock.now();
    const groupId = group.id;
    const failed = await this.checks(tx, group, rules);
    if (failed.length)
      throw new AppError('ACTIVATION_PRECONDITION_FAILED', undefined, { failedChecks: failed });

    const spec = rulesFromRow(rules);
    const schedule = computeSchedule(scheduleRulesOf(spec));
    const violation = scheduleViolation(schedule);
    if (violation)
      throw new AppError('SCHEDULE_INVALID', undefined, { round: violation.round, reason: violation.code });

    let current = group;
    if (current.status === 'RECRUITING') {
      // Full and confirmed but the READY event has not been observed yet.
      await this.engine.setStatus(tx, current, 'READY');
      current = await tx.ekubGroup.findUniqueOrThrow({ where: { id: groupId } });
    }

    const positions = await tx.payoutPosition.findMany({ where: { groupId } });
    const byPosition = new Map(positions.map((p) => [p.position, p.membershipId]));
    const memberIds = positions.map((p) => p.membershipId);
    const pool = expectedPool(spec);

    for (const s of schedule) {
      const round = await tx.round.create({
        data: {
          groupId,
          ruleVersionId: rules.id,
          roundNumber: s.roundNumber,
          startsAt: s.startsAt,
          contributionDeadline: s.contributionDeadline,
          graceEndsAt: s.graceEndsAt,
          scheduledPayoutAt: s.scheduledPayoutAt,
          recipientMembershipId: byPosition.get(s.roundNumber)!,
          expectedPoolAmount: pool,
        },
      });
      // One obligation per member for each of the round's payments, each with its own dates.
      // The first opens with the round; later ones open on their own day (opensAt).
      await tx.contributionObligation.createMany({
        data: s.installments.flatMap((p) =>
          memberIds.map((membershipId) => ({
            roundId: round.id,
            groupId,
            membershipId,
            installmentNumber: p.number,
            opensAt: p.number === 1 ? null : p.startsAt,
            amountDue: spec.contributionAmount,
            dueAt: p.deadline,
            graceEndsAt: p.graceEndsAt,
          })),
        ),
      });
    }

    await tx.payoutPosition.updateMany({ where: { groupId }, data: { lockedAt: now } });
    await tx.ekubRuleVersion.update({
      where: { id: rules.id },
      data: { status: 'ACTIVE', activatedAt: now },
    });
    const live = await tx.membership.findMany({ where: { groupId, status: 'CONFIRMED' } });
    await tx.membership.updateMany({
      where: { groupId, status: 'CONFIRMED' },
      data: { status: 'ACTIVE', activatedAt: now, version: { increment: 1 } },
    });
    for (const m of live) await this.engine.event(tx, m.id, 'ACTIVATED', 'CONFIRMED', 'ACTIVE', actor);
    // People who joined through someone now count towards that person's referral reward.
    await this.referrals.qualify(tx, groupId, now);
    await this.createLedgerAccounts(tx, current);
    await this.engine.setStatus(tx, current, 'ACTIVE');
    // Pending invitations and applications are moot once the group runs.
    await tx.invitation.updateMany({
      where: { groupId, status: 'PENDING' },
      data: { status: 'REVOKED', revokedAt: now },
    });
    await tx.membershipApplication.updateMany({
      where: { groupId, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'] } },
      data: { status: 'EXPIRED', decisionReasonCode: 'GROUP_ACTIVATED', waitlistPosition: null },
    });

    await this.audit.record(tx, {
      actorType: actor.type,
      actorId: actor.id,
      action: 'ekub.activated',
      resourceType: 'ekub_group',
      resourceId: groupId,
      groupId,
      outcome: 'SUCCESS',
      changes: {
        rulesVersion: rules.version,
        rulesHash: rules.agreementHash,
        rounds: schedule.length,
        obligations: schedule.length * memberIds.length,
      },
      ...clientAudit(client),
    });
  }

  /** The group's pool accounts in the book matching its operating mode (docs/07 §2). */
  private async createLedgerAccounts(tx: Tx, group: EkubGroup): Promise<void> {
    const accounts: Array<{ code: string; type: LedgerAccountType; name: string }> =
      group.operatingMode === 'TRACKING'
        ? [
            {
              code: `TRACKING:ASSET:MEMBER_PAID_OFFPLATFORM:${group.id}`,
              type: 'ASSET',
              name: `${group.referenceCode} contributions paid off-platform`,
            },
            {
              code: `TRACKING:LIABILITY:GROUP_POOL:${group.id}`,
              type: 'LIABILITY',
              name: `${group.referenceCode} pool (tracked)`,
            },
          ]
        : [
            {
              code: `CUSTODY:LIABILITY:GROUP_POOL:${group.id}`,
              type: 'LIABILITY',
              name: `${group.referenceCode} pool`,
            },
          ];
    for (const a of accounts) {
      await tx.ledgerAccount.upsert({
        where: { code: a.code },
        create: {
          code: a.code,
          book: group.operatingMode === 'TRACKING' ? 'TRACKING' : 'CUSTODY',
          type: a.type,
          normalBalance: a.type === 'ASSET' ? 'DEBIT' : 'CREDIT',
          ownerType: 'GROUP',
          ownerId: group.id,
          name: a.name,
        },
        update: {},
      });
    }
  }
}
