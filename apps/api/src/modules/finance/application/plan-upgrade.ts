import type { BillingInterval, Subscription, SubscriptionPlan } from '@prisma/client';

export const MONTHS: Record<BillingInterval, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

/** Price over a year, to tell a bigger plan from a smaller one across billing intervals. */
export const perYear = (p: Pick<SubscriptionPlan, 'price' | 'billingInterval'>) =>
  p.price * BigInt(12 / MONTHS[p.billingInterval]);
export const minBig = (a: bigint, b: bigint) => (a < b ? a : b);

/** What is left of a paid plan: its price times the share of the period still to run. */
export function unusedValue(
  live: Pick<Subscription, 'status' | 'currentPeriodStart' | 'currentPeriodEnd'> & {
    plan: Pick<SubscriptionPlan, 'price'>;
  },
  now: Date,
): bigint {
  if (live.status !== 'ACTIVE') return 0n;
  const total = live.currentPeriodEnd.getTime() - live.currentPeriodStart.getTime();
  const left = live.currentPeriodEnd.getTime() - now.getTime();
  if (total <= 0 || left <= 0) return 0n;
  return (live.plan.price * BigInt(Math.min(left, total))) / BigInt(total);
}
