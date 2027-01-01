import { AppError } from '../../../common/errors/app-error';
import { lateFeeFor, expectedPool } from './round-plan';
import {
  agreementHash,
  changedRuleFields,
  mergeRules,
  potPerRound,
  RulesContext,
  RulesInput,
  rulesView,
  validateRules,
} from './rules';
import {
  assertTransition,
  canTransition,
  GROUP_TRANSITIONS,
  MEMBERSHIP_TRANSITIONS,
  OBLIGATION_TRANSITIONS,
  ROUND_TRANSITIONS,
} from './state-machines';

const AGREEMENT = 'Each member pays the agreed amount every week before the deadline. '.repeat(2);

export const VALID_RULES: RulesInput = {
  contributionAmount: '1000.00',
  frequency: 'WEEKLY',
  maxMembers: 5,
  startDate: '2027-02-01',
  deadline: { offsetDays: 2, localTime: '18:00' },
  gracePeriodHours: 24,
  defaultAfterDays: 14,
  payoutOffsetDays: 1,
  payoutAllocationMethod: 'PREDETERMINED_ROTATION',
  contributionCollector: 'RECIPIENT_DIRECT',
  shortfallPolicy: 'BLOCK_UNTIL_SETTLED',
  lateFee: { type: 'NONE' },
  minKycLevel: 'L1_BASIC',
  requiresJoinApproval: true,
  membershipRequirements: { minAge: 18 },
  cancellationPolicy: { notes: 'Cancelled before activation only.' },
  exitPolicy: { exitAfterActivation: 'NOT_ALLOWED' },
  agreement: { locale: 'en', text: AGREEMENT },
};

const CTX: RulesContext = {
  today: '2027-01-10',
  minAmount: 1_000n,
  maxAmount: 50_000_000n,
  maxMembersLimit: 50,
  maxLateFeeBps: 1000,
  operatingMode: 'TRACKING',
  requireFutureStart: true,
};

function errorOf(fn: () => void): AppError {
  try {
    fn();
  } catch (e) {
    return e as AppError;
  }
  throw new Error('expected an error');
}

const fields = (e: AppError) => (e.errors ?? []).map((f) => `${f.field}:${f.code}`);

describe('rules', () => {
  it('merges and validates a complete rule set; rounds = members (v1)', () => {
    const spec = mergeRules(null, VALID_RULES);
    expect(spec.contributionAmount).toBe(100_000n);
    expect(spec.numberOfRounds).toBe(5);
    expect(() => validateRules(spec, CTX)).not.toThrow();
  });

  it('reports every missing field on creation', () => {
    const e = errorOf(() => mergeRules(null, { ...VALID_RULES, frequency: undefined }));
    expect(fields(e)).toEqual(['rules.frequency:REQUIRED']);
  });

  it('enforces amount, plan member limit, future start and collector/mode consistency', () => {
    const spec = mergeRules(null, {
      ...VALID_RULES,
      contributionAmount: '5.00',
      maxMembers: 60,
      startDate: '2027-01-10',
      contributionCollector: 'PLATFORM',
    });
    expect(fields(errorOf(() => validateRules(spec, CTX)))).toEqual([
      'rules.contributionAmount:OUT_OF_RANGE',
      'rules.maxMembers:PLAN_LIMIT',
      'rules.startDate:MUST_BE_FUTURE',
      'rules.contributionCollector:MODE_MISMATCH',
    ]);
  });

  it('keeps the pot of a round (contribution × members) within the plan when the organizer or winner collects', () => {
    // 1000 birr × 5 members = 5000 birr a round.
    const spec = mergeRules(null, VALID_RULES);
    expect(potPerRound(spec)).toBe(500_000n);
    expect(() => validateRules(spec, { ...CTX, maxPotPerRound: 500_000n })).not.toThrow();
    expect(() => validateRules(spec, { ...CTX, maxPotPerRound: null })).not.toThrow();
    const e = errorOf(() => validateRules(spec, { ...CTX, maxPotPerRound: 400_000n }));
    expect(fields(e)).toEqual(['rules.contributionAmount:POT_OVER_PLAN']);
    expect(e.errors?.[0]?.message).toContain('5000.00 birr');
    expect(e.errors?.[0]?.message).toContain('up to 4000.00');
    const organizer = mergeRules(null, { ...VALID_RULES, contributionCollector: 'ORGANIZER' });
    expect(fields(errorOf(() => validateRules(organizer, { ...CTX, maxPotPerRound: 400_000n })))).toContain(
      'rules.contributionAmount:POT_OVER_PLAN',
    );
    // Ekubs paid through the Digital Ekub account need no plan, so no plan limit either.
    const company = mergeRules(null, { ...VALID_RULES, contributionCollector: 'COMPANY' });
    expect(() =>
      validateRules(company, { ...CTX, maxPotPerRound: 400_000n, requireFutureStart: false }),
    ).not.toThrow();
  });

  it('takes payments per round: the pot and pool multiply by it, 1 stays out of the agreement', () => {
    const one = mergeRules(null, VALID_RULES);
    expect(one.paymentsPerRound).toBeUndefined();
    expect(mergeRules(null, { ...VALID_RULES, paymentsPerRound: 1 })).toEqual(one);
    const four = mergeRules(null, { ...VALID_RULES, paymentsPerRound: 4 });
    expect(four.paymentsPerRound).toBe(4);
    expect(() => validateRules(four, CTX)).not.toThrow();
    // 1,000 birr × 5 members × 4 payments.
    expect(potPerRound(four)).toBe(2_000_000n);
    expect(expectedPool(four)).toBe(2_000_000n);
    expect(rulesView(four, { version: 1, status: 'DRAFT', hash: 'h' }).paymentsPerRound).toBe(4);
    expect(changedRuleFields(one, four)).toEqual(['paymentsPerRound']);
    const tooMany = mergeRules(null, { ...VALID_RULES, paymentsPerRound: 13 });
    expect(() => validateRules(tooMany, CTX)).toThrow(
      expect.objectContaining({
        errors: expect.arrayContaining([
          expect.objectContaining({ field: 'rules.paymentsPerRound', code: 'OUT_OF_RANGE' }),
        ]),
      }),
    );
  });

  it('caps late fees at the configured percentage of the contribution', () => {
    const tooHigh = mergeRules(null, { ...VALID_RULES, lateFee: { type: 'FIXED', amount: '100.01' } });
    expect(fields(errorOf(() => validateRules(tooHigh, CTX)))).toEqual(['rules.lateFee.amount:TOO_HIGH']);
    const ok = mergeRules(null, { ...VALID_RULES, lateFee: { type: 'FIXED', amount: '100.00' } });
    expect(() => validateRules(ok, CTX)).not.toThrow();
    const bps = mergeRules(null, { ...VALID_RULES, lateFee: { type: 'BASIS_POINTS', basisPoints: 1001 } });
    expect(fields(errorOf(() => validateRules(bps, CTX)))).toEqual(['rules.lateFee.basisPoints:TOO_HIGH']);
  });

  it('rejects an impossible schedule with SCHEDULE_INVALID', () => {
    const spec = mergeRules(null, {
      ...VALID_RULES,
      frequency: 'DAILY',
      deadline: { offsetDays: 0, localTime: '18:00' },
    });
    const e = errorOf(() => validateRules(spec, CTX));
    expect(e.code).toBe('SCHEDULE_INVALID');
    expect(e.extensions).toEqual({ round: 1, reason: 'PAYOUT_AFTER_NEXT_DEADLINE' });
  });

  it('agreement hash is deterministic, version- and group-bound, and changes with any rule', () => {
    const spec = mergeRules(null, VALID_RULES);
    const h = agreementHash('g1', 1, spec);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(agreementHash('g1', 1, mergeRules(null, VALID_RULES))).toBe(h);
    expect(agreementHash('g2', 1, spec)).not.toBe(h);
    expect(agreementHash('g1', 2, spec)).not.toBe(h);
    const changed = mergeRules(spec, { agreement: { text: `${AGREEMENT} Amended.` } });
    expect(agreementHash('g1', 1, changed)).not.toBe(h);
    expect(changedRuleFields(spec, changed)).toEqual(['agreementText']);
  });

  it('views money as decimal strings, never numbers', () => {
    const view = rulesView(mergeRules(null, VALID_RULES), { version: 1, status: 'DRAFT', hash: 'h' });
    expect(view.contribution).toEqual({ amount: '1000.00', currency: 'ETB' });
  });

  it('late fees round down and pools multiply exactly', () => {
    expect(
      lateFeeFor({ lateFeeType: 'BASIS_POINTS', lateFeeBasisPoints: 333, lateFeeAmount: null }, 100_001n),
    ).toBe(3_330n);
    expect(
      lateFeeFor({ lateFeeType: 'FIXED', lateFeeAmount: 5_000n, lateFeeBasisPoints: null }, 100_000n),
    ).toBe(5_000n);
    expect(lateFeeFor({ lateFeeType: 'NONE', lateFeeAmount: null, lateFeeBasisPoints: null }, 100_000n)).toBe(
      0n,
    );
    expect(expectedPool(mergeRules(null, VALID_RULES))).toBe(500_000n);
  });
});

describe('state machines (docs/06)', () => {
  it('rejects illegal transitions with an invariant violation', () => {
    expect(() => assertTransition(GROUP_TRANSITIONS, 'DRAFT', 'ACTIVE', 'group')).toThrow();
    expect(() => assertTransition(GROUP_TRANSITIONS, 'RECRUITING', 'READY', 'group')).not.toThrow();
    expect(canTransition(MEMBERSHIP_TRANSITIONS, 'ACTIVE', 'EXITED')).toBe(false); // D-17
    expect(canTransition(OBLIGATION_TRANSITIONS, 'SETTLED', 'DUE')).toBe(false);
    expect(canTransition(ROUND_TRANSITIONS, 'COMPLETED', 'COLLECTING')).toBe(false);
  });

  it('terminal states have no exits', () => {
    for (const s of ['CLOSED', 'CANCELLED', 'TERMINATED'] as const) expect(GROUP_TRANSITIONS[s]).toEqual([]);
    for (const s of ['EXITED', 'REMOVED', 'REPLACED'] as const) expect(MEMBERSHIP_TRANSITIONS[s]).toEqual([]);
    for (const s of ['WAIVED', 'CANCELLED'] as const) expect(OBLIGATION_TRANSITIONS[s]).toEqual([]);
    // A settled obligation reopens only through a provider-evidenced chargeback.
    expect(OBLIGATION_TRANSITIONS.SETTLED).toEqual(['OVERDUE']);
    expect(ROUND_TRANSITIONS.CANCELLED).toEqual([]);
    // A completed round reopens only through a provider-evidenced payout reversal.
    expect(ROUND_TRANSITIONS.COMPLETED).toEqual(['PAYOUT_PENDING']);
  });

  it('every target state is itself a known state', () => {
    for (const table of [
      GROUP_TRANSITIONS,
      MEMBERSHIP_TRANSITIONS,
      ROUND_TRANSITIONS,
      OBLIGATION_TRANSITIONS,
    ]) {
      const states = new Set(Object.keys(table));
      for (const targets of Object.values(table) as string[][])
        for (const t of targets) expect(states.has(t)).toBe(true);
    }
  });
});
