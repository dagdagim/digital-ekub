import { perYear, unusedValue } from './plan-upgrade';

const day = 86_400_000;
const start = new Date('2027-01-01T00:00:00Z');
const end = new Date(start.getTime() + 30 * day);
const live = (status: string, price = 30_000n) =>
  ({ status, currentPeriodStart: start, currentPeriodEnd: end, plan: { price } }) as Parameters<
    typeof unusedValue
  >[0];

describe('plan upgrades', () => {
  it('compares plans by their price over a year, whatever the billing interval', () => {
    expect(perYear({ price: 15_000n, billingInterval: 'MONTHLY' })).toBe(180_000n);
    expect(perYear({ price: 40_000n, billingInterval: 'QUARTERLY' })).toBe(160_000n);
    expect(perYear({ price: 150_000n, billingInterval: 'YEARLY' })).toBe(150_000n);
  });

  it('credits the share of a paid period still to run', () => {
    expect(unusedValue(live('ACTIVE'), start)).toBe(30_000n);
    expect(unusedValue(live('ACTIVE'), new Date(start.getTime() + 10 * day))).toBe(20_000n);
    expect(unusedValue(live('ACTIVE'), new Date(start.getTime() + 29.5 * day))).toBe(500n);
  });

  it('credits nothing for an ended, unpaid or trial period', () => {
    expect(unusedValue(live('ACTIVE'), end)).toBe(0n);
    expect(unusedValue(live('ACTIVE'), new Date(end.getTime() + day))).toBe(0n);
    expect(unusedValue(live('TRIALING'), start)).toBe(0n);
    expect(unusedValue(live('PAST_DUE'), start)).toBe(0n);
  });
});
