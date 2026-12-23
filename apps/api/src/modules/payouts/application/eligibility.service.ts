import { Injectable } from '@nestjs/common';
import type { ContributionCollector, Membership, PayoutAccount, Round, User } from '@prisma/client';
import { AppConfigService } from '../../../config/config.service';
import { Money } from '../../../common/money/money';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { addHours, Clock } from '../../../common/time/clock';
import { LedgerService } from '../../ledger/application/ledger.service';
import { SystemFlags } from '../../ledger/application/system-flags';
import { Accounts } from '../../ledger/domain/accounts';
import { EligibilityCheck, evaluateEligibility } from '../domain/eligibility';

/** Actions after which payouts wait NEW_DEVICE_PAYOUT_HOLD_HOURS (docs/10 §4). */
const HOLD_ACTIONS = ['auth.device_trusted', 'auth.pin_reset', 'user.phone_changed'];
const OPEN_DISPUTE = ['OPEN', 'ASSIGNED', 'AWAITING_INFO', 'UNDER_REVIEW', 'ESCALATED'] as const;

export interface EligibilityResult {
  round: Round;
  groupId: string;
  custodial: boolean;
  collector: ContributionCollector;
  recipient: (Membership & { user: Pick<User, 'id' | 'kycLevel'> }) | null;
  payoutAccount: PayoutAccount | null;
  amount: Money;
  checks: EligibilityCheck[];
  evaluatedAt: Date;
}

@Injectable()
export class PayoutEligibility {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly ledger: LedgerService,
    private readonly flags: SystemFlags,
  ) {}

  /** Gathers the facts for one round at one instant and runs the pure checks. */
  async evaluate(db: Tx | PrismaService, roundId: string): Promise<EligibilityResult> {
    const now = this.clock.now();
    const round = await db.round.findUniqueOrThrow({
      where: { id: roundId },
      include: {
        group: true,
        ruleVersion: { select: { contributionCollector: true, minKycLevel: true, shortfallPolicy: true } },
        recipient: { include: { user: { select: { id: true, kycLevel: true } } } },
      },
    });
    const custodial = round.group.operatingMode !== 'TRACKING';
    const recipient = round.recipient;

    const confirmed = await db.contribution.aggregate({
      where: { status: 'CONFIRMED', obligation: { roundId } },
      _sum: { amount: true },
    });
    // Contributions the guarantee fund paid in for members who missed them count toward the pot.
    const covered = await db.guaranteeCover.aggregate({
      where: { roundId, status: 'EXECUTED' },
      _sum: { amount: true },
    });
    const amount = Money.ofSantim((confirmed._sum.amount ?? 0n) + (covered._sum.amount ?? 0n));
    const unsettled = await db.contributionObligation.count({
      where: { roundId, status: { notIn: ['SETTLED', 'WAIVED', 'CANCELLED'] } },
    });

    let arrears = 0;
    let previouslyPaid = false;
    let holdUntil: Date | null = null;
    let account: PayoutAccount | null = null;
    if (recipient) {
      arrears = await db.contributionObligation.count({
        where: { membershipId: recipient.id, status: { in: ['OVERDUE', 'DEFAULTED'] } },
      });
      previouslyPaid =
        (await db.payout.count({
          where: {
            status: 'CONFIRMED',
            payoutRequest: { recipientMembershipId: recipient.id, roundId: { not: roundId } },
          },
        })) > 0;
      const lastSensitive = await db.auditLog.findFirst({
        where: { actorId: recipient.userId, action: { in: HOLD_ACTIONS }, outcome: 'SUCCESS' },
        orderBy: { occurredAt: 'desc' },
        select: { occurredAt: true },
      });
      holdUntil = lastSensitive
        ? addHours(lastSensitive.occurredAt, this.config.get('NEW_DEVICE_PAYOUT_HOLD_HOURS'))
        : null;
      if (custodial) {
        account = await db.payoutAccount.findFirst({
          where: { userId: recipient.userId, disabledAt: null, status: { not: 'DISABLED' } },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        });
      }
    }

    const blockingDisputes = await db.dispute.count({
      where: {
        blocksPayout: true,
        status: { in: [...OPEN_DISPUTE] },
        OR: [{ groupId: round.groupId }, { roundId }],
      },
    });
    const blockingRiskEvents = await db.riskEvent.count({
      where: {
        isBlocking: true,
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
        OR: [{ groupId: round.groupId }, ...(recipient ? [{ subjectUserId: recipient.userId }] : [])],
      },
    });
    const pool = await this.ledger.balance(
      custodial ? Accounts.custodyPool(round.groupId) : Accounts.trackingPool(round.groupId),
      { db },
    );

    const checks = evaluateEligibility({
      now,
      custodial,
      groupActive: round.group.status === 'ACTIVE',
      roundStatus: round.status,
      scheduledPayoutAt: round.scheduledPayoutAt,
      unsettledObligations: unsettled,
      shortfallPolicy: round.ruleVersion.shortfallPolicy,
      recipient: recipient
        ? {
            membershipStatus: recipient.status,
            arrears,
            kycLevel: recipient.user.kycLevel,
            previouslyPaid,
            securityHoldUntil: holdUntil,
          }
        : null,
      minKycLevel: round.ruleVersion.minKycLevel,
      amountSantim: amount.santim,
      l2ThresholdSantim: Money.parse(this.config.get('PAYOUT_L2_KYC_THRESHOLD')).santim,
      payoutAccount: account
        ? { status: account.status, cooldownUntil: account.cooldownUntil, nameMatch: account.nameMatchStatus }
        : null,
      blockingDisputes,
      blockingRiskEvents,
      poolBalanceSantim: pool.santim,
      payoutsPaused: (await this.flags.payoutsPaused(db)).paused,
    });

    const { group: _g, ruleVersion, recipient: _r, ...plainRound } = round;
    return {
      round: plainRound as Round,
      groupId: round.groupId,
      custodial,
      collector: ruleVersion.contributionCollector,
      recipient,
      payoutAccount: account,
      amount,
      checks,
      evaluatedAt: now,
    };
  }

  snapshot(r: EligibilityResult, extra: Record<string, unknown> = {}) {
    return {
      evaluatedAt: r.evaluatedAt.toISOString(),
      amount: r.amount.toJSON(),
      recipientMembershipId: r.recipient?.id ?? null,
      payoutAccountId: r.payoutAccount?.id ?? null,
      checks: r.checks,
      ...extra,
    };
  }
}
