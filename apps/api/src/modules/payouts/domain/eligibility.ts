import type { KycLevel, MembershipStatus, RoundStatus } from '@prisma/client';
import { kycAtLeast } from '../../../common/domain/kyc-level';

export type EligibilityCode =
  | 'ROUND_COLLECTION_COMPLETE'
  | 'SHORTFALL_POLICY_SATISFIED'
  | 'SCHEDULED_DATE_REACHED'
  | 'GROUP_AND_ROUND_ACTIVE'
  | 'RECIPIENT_IN_GOOD_STANDING'
  | 'RECIPIENT_NOT_PREVIOUSLY_PAID'
  | 'RECIPIENT_KYC_LEVEL'
  | 'PAYOUT_ACCOUNT_ACTIVE'
  | 'NO_SECURITY_HOLD'
  | 'NO_BLOCKING_DISPUTE'
  | 'NO_BLOCKING_RISK_HOLD'
  | 'POOL_BALANCE_SUFFICIENT'
  | 'PAYOUTS_NOT_PAUSED';

export interface EligibilityCheck {
  code: EligibilityCode;
  passed: boolean;
  detail: string;
}

/** Everything the decision needs, gathered by the service at one point in time. */
export interface EligibilityFacts {
  now: Date;
  custodial: boolean;
  groupActive: boolean;
  roundStatus: RoundStatus;
  scheduledPayoutAt: Date;
  unsettledObligations: number;
  shortfallPolicy: string;
  recipient: {
    membershipStatus: MembershipStatus;
    arrears: number;
    kycLevel: KycLevel;
    previouslyPaid: boolean;
    securityHoldUntil: Date | null;
  } | null;
  minKycLevel: KycLevel;
  amountSantim: bigint;
  l2ThresholdSantim: bigint;
  payoutAccount: {
    status: string;
    cooldownUntil: Date | null;
    nameMatch: string;
  } | null;
  blockingDisputes: number;
  blockingRiskEvents: number;
  poolBalanceSantim: bigint;
  payoutsPaused: boolean;
}

/** Payout eligibility (docs/07 §4.1). Pure: evaluated at request, at approval and before execution. */
export function evaluateEligibility(f: EligibilityFacts): EligibilityCheck[] {
  const checks: EligibilityCheck[] = [];
  const add = (code: EligibilityCode, passed: boolean, detail: string) =>
    checks.push({ code, passed, detail });
  const r = f.recipient;

  add(
    'ROUND_COLLECTION_COMPLETE',
    ['COLLECTION_COMPLETE', 'PAYOUT_PENDING'].includes(f.roundStatus),
    `Round is ${f.roundStatus}`,
  );
  add(
    'SHORTFALL_POLICY_SATISFIED',
    f.unsettledObligations === 0,
    f.unsettledObligations === 0
      ? 'Every contribution is settled'
      : `${f.unsettledObligations} contributions outstanding (${f.shortfallPolicy})`,
  );
  // Everyone paid and every payment is confirmed: the pot goes out now, not at the scheduled time.
  // The scheduled time is the latest it waits for, while payments are still coming in.
  const allIn =
    f.unsettledObligations === 0 && ['COLLECTION_COMPLETE', 'PAYOUT_PENDING'].includes(f.roundStatus);
  add(
    'SCHEDULED_DATE_REACHED',
    allIn || f.now >= f.scheduledPayoutAt,
    allIn
      ? 'Everyone has paid: the pot can be handed over now'
      : `Payout scheduled for ${f.scheduledPayoutAt.toISOString()}`,
  );
  add(
    'GROUP_AND_ROUND_ACTIVE',
    f.groupActive && f.roundStatus !== 'SUSPENDED',
    'Group and round must not be suspended',
  );
  add(
    'RECIPIENT_IN_GOOD_STANDING',
    !!r && r.membershipStatus === 'ACTIVE' && r.arrears === 0,
    r ? `Membership ${r.membershipStatus}, ${r.arrears} unpaid obligations` : 'No recipient allocated',
  );
  add('RECIPIENT_NOT_PREVIOUSLY_PAID', !!r && !r.previouslyPaid, 'The recipient receives the pool once');
  const needKyc: KycLevel =
    f.amountSantim > f.l2ThresholdSantim || f.minKycLevel === 'L2_VERIFIED' ? 'L2_VERIFIED' : f.minKycLevel;
  add('RECIPIENT_KYC_LEVEL', !!r && kycAtLeast(r.kycLevel, needKyc), `Requires ${needKyc}`);
  if (f.custodial) {
    const a = f.payoutAccount;
    add(
      'PAYOUT_ACCOUNT_ACTIVE',
      !!a &&
        a.status === 'ACTIVE' &&
        (!a.cooldownUntil || a.cooldownUntil <= f.now) &&
        a.nameMatch !== 'MISMATCH',
      a ? `Account ${a.status}, name match ${a.nameMatch}` : 'No default payout account',
    );
  }
  add(
    'NO_SECURITY_HOLD',
    !!r && (!r.securityHoldUntil || r.securityHoldUntil <= f.now),
    r?.securityHoldUntil && r.securityHoldUntil > f.now
      ? `Security hold until ${r.securityHoldUntil.toISOString()}`
      : 'No recent new device, PIN reset or phone change',
  );
  add('NO_BLOCKING_DISPUTE', f.blockingDisputes === 0, `${f.blockingDisputes} blocking disputes`);
  add('NO_BLOCKING_RISK_HOLD', f.blockingRiskEvents === 0, `${f.blockingRiskEvents} blocking risk events`);
  add(
    'POOL_BALANCE_SUFFICIENT',
    f.amountSantim > 0n && f.poolBalanceSantim >= f.amountSantim,
    `Pool holds ${f.poolBalanceSantim} santim for ${f.amountSantim}`,
  );
  add(
    'PAYOUTS_NOT_PAUSED',
    !f.payoutsPaused,
    f.payoutsPaused ? 'Payouts are paused platform-wide' : 'Payouts enabled',
  );
  return checks;
}

export const eligible = (checks: EligibilityCheck[]) => checks.every((c) => c.passed);
export const failedChecks = (checks: EligibilityCheck[]) =>
  checks.filter((c) => !c.passed).map((c) => c.code);
