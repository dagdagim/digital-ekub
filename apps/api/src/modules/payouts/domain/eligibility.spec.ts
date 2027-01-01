import { eligible, EligibilityFacts, evaluateEligibility, failedChecks } from './eligibility';

const now = new Date('2027-02-01T12:00:00Z');
const ok: EligibilityFacts = {
  now,
  custodial: true,
  groupActive: true,
  roundStatus: 'PAYOUT_PENDING',
  scheduledPayoutAt: new Date('2027-02-01T06:00:00Z'),
  unsettledObligations: 0,
  shortfallPolicy: 'BLOCK_UNTIL_SETTLED',
  recipient: {
    membershipStatus: 'ACTIVE',
    arrears: 0,
    kycLevel: 'L1_BASIC',
    previouslyPaid: false,
    securityHoldUntil: null,
  },
  minKycLevel: 'L1_BASIC',
  amountSantim: 300_000n,
  l2ThresholdSantim: 2_000_000n,
  payoutAccount: { status: 'ACTIVE', cooldownUntil: null, nameMatch: 'MATCHED' },
  blockingDisputes: 0,
  blockingRiskEvents: 0,
  poolBalanceSantim: 300_000n,
  payoutsPaused: false,
};

describe('payout eligibility (PO-02)', () => {
  it('passes when every check passes', () => {
    expect(eligible(evaluateEligibility(ok))).toBe(true);
  });

  it.each<[string, Partial<EligibilityFacts>]>([
    ['ROUND_COLLECTION_COMPLETE', { roundStatus: 'COLLECTING' }],
    ['SHORTFALL_POLICY_SATISFIED', { unsettledObligations: 1 }],
    ['GROUP_AND_ROUND_ACTIVE', { groupActive: false }],
    ['RECIPIENT_IN_GOOD_STANDING', { recipient: { ...ok.recipient!, membershipStatus: 'SUSPENDED' } }],
    ['RECIPIENT_NOT_PREVIOUSLY_PAID', { recipient: { ...ok.recipient!, previouslyPaid: true } }],
    ['RECIPIENT_KYC_LEVEL', { amountSantim: 2_500_000n, poolBalanceSantim: 2_500_000n }],
    [
      'PAYOUT_ACCOUNT_ACTIVE',
      { payoutAccount: { status: 'PENDING_COOLDOWN', cooldownUntil: null, nameMatch: 'MATCHED' } },
    ],
    [
      'NO_SECURITY_HOLD',
      { recipient: { ...ok.recipient!, securityHoldUntil: new Date('2027-02-02T00:00:00Z') } },
    ],
    ['NO_BLOCKING_DISPUTE', { blockingDisputes: 1 }],
    ['NO_BLOCKING_RISK_HOLD', { blockingRiskEvents: 1 }],
    ['POOL_BALANCE_SUFFICIENT', { poolBalanceSantim: 299_999n }],
    ['PAYOUTS_NOT_PAUSED', { payoutsPaused: true }],
  ])('%s fails on its own', (code, change) => {
    expect(failedChecks(evaluateEligibility({ ...ok, ...change }))).toEqual([code]);
  });

  it('everyone paid and confirmed: the pot goes out now, before the scheduled time', () => {
    const early = { ...ok, scheduledPayoutAt: new Date('2027-02-02T06:00:00Z') };
    expect(eligible(evaluateEligibility(early))).toBe(true);
    expect(eligible(evaluateEligibility({ ...early, roundStatus: 'COLLECTION_COMPLETE' }))).toBe(true);
  });

  it('while a payment is still missing, it waits for the scheduled time as well', () => {
    const early = {
      ...ok,
      roundStatus: 'OVERDUE' as const,
      unsettledObligations: 1,
      scheduledPayoutAt: new Date('2027-02-02T06:00:00Z'),
    };
    expect(failedChecks(evaluateEligibility(early))).toEqual([
      'ROUND_COLLECTION_COMPLETE',
      'SHORTFALL_POLICY_SATISFIED',
      'SCHEDULED_DATE_REACHED',
    ]);
  });

  it('a payout account in cooldown or with a name mismatch is not usable (PO-09)', () => {
    const later = new Date('2027-02-03T00:00:00Z');
    expect(
      failedChecks(
        evaluateEligibility({
          ...ok,
          payoutAccount: { status: 'ACTIVE', cooldownUntil: later, nameMatch: 'MATCHED' },
        }),
      ),
    ).toEqual(['PAYOUT_ACCOUNT_ACTIVE']);
    expect(
      failedChecks(
        evaluateEligibility({
          ...ok,
          payoutAccount: { status: 'ACTIVE', cooldownUntil: null, nameMatch: 'MISMATCH' },
        }),
      ),
    ).toEqual(['PAYOUT_ACCOUNT_ACTIVE']);
  });

  it('tracking payouts do not need a payout account', () => {
    const checks = evaluateEligibility({ ...ok, custodial: false, payoutAccount: null });
    expect(checks.map((c) => c.code)).not.toContain('PAYOUT_ACCOUNT_ACTIVE');
    expect(eligible(checks)).toBe(true);
  });
});
