import { companyPayout, FeeRate, feeOn, rateLabel } from './platform-fees';

const bps = (basisPoints: number, extra: Partial<FeeRate> = {}): FeeRate => ({
  scheduleId: 's',
  code: 'c',
  version: 1,
  calculation: 'BASIS_POINTS',
  basisPoints,
  fixedAmount: null,
  minAmount: null,
  maxAmount: null,
  disclosure: { en: 'x', am: 'x' },
  ...extra,
});

describe('platform fees', () => {
  it('rounds down, so a member is never charged a santim too much', () => {
    expect(feeOn(bps(250), 333_33n)).toBe(833n); // 2.5% of 333.33 ETB = 8.33325 ETB
    expect(feeOn(bps(250), 0n)).toBe(0n);
    expect(feeOn(null, 100_000n)).toBe(0n);
  });

  it('applies the schedule’s minimum and maximum, and never more than the base', () => {
    expect(feeOn(bps(100, { minAmount: '1000' }), 50_000n)).toBe(1000n);
    expect(feeOn(bps(100, { maxAmount: '2000' }), 1_000_000n)).toBe(2000n);
    expect(feeOn(bps(100, { minAmount: '1000' }), 500n)).toBe(500n);
    expect(feeOn({ ...bps(0), calculation: 'FIXED', fixedAmount: '1500', basisPoints: null }, 100_000n)).toBe(
      1500n,
    );
    expect(feeOn({ ...bps(100), calculation: 'FIXED_PLUS_BASIS_POINTS', fixedAmount: '500' }, 100_000n)).toBe(
      1500n,
    );
  });

  it('splits a company round: recipient gets the pot less service fee, late-fee share and guarantee share', () => {
    const b = companyPayout({
      contributions: 300_000n, // 3,000 ETB
      lateFees: 10_000n, // 100 ETB
      fees: { payoutServiceFee: bps(200), lateFeeShare: bps(5000), guaranteeFund: bps(100) },
    });
    expect(b).toEqual({
      contributions: 300_000n,
      lateFees: 10_000n,
      gross: 310_000n,
      serviceFee: 6_000n,
      serviceFeeDiscount: 0n,
      lateFeeShare: 5_000n,
      guaranteeFund: 3_000n,
      net: 296_000n,
    });
  });

  it('gives trusted payers the admin-set part of the service fee back', () => {
    const b = companyPayout({
      contributions: 300_000n,
      lateFees: 0n,
      fees: { payoutServiceFee: bps(200), lateFeeShare: null, guaranteeFund: null },
      serviceFeeDiscountBps: 5000,
    });
    expect(b.serviceFeeDiscount).toBe(3_000n);
    expect(b.net).toBe(297_000n);
  });

  it('with no active schedules the recipient gets everything', () => {
    expect(companyPayout({ contributions: 100n, lateFees: 5n, fees: null }).net).toBe(105n);
  });

  it('describes a rate in plain words', () => {
    expect(rateLabel(bps(250, { minAmount: '1000' }))).toBe('2.5% (min 10.00 ETB)');
    expect(rateLabel(null)).toBeNull();
  });
});
