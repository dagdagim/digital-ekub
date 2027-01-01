import { msg } from '@/i18n/translate';

/*
 * How often members pay and how often the pot goes out, in plain words. An Ekub may collect
 * several payments before one pot goes out (members pay every week, the pot every 4 weeks).
 */

export type Cadence = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';

/** Translation key and values: "Week 2 of 4". */
export type Words = [string, Record<string, string | number>?];

/** Which of the round's payments this is, named by how often members pay. */
export function paymentOfRound(frequency: string, n: number, of: number): Words {
  switch (frequency) {
    case 'DAILY':
      return [msg('Day {n} of {total}'), { n, total: of }];
    case 'WEEKLY':
      return [msg('Week {n} of {total}'), { n, total: of }];
    case 'MONTHLY':
      return [msg('Month {n} of {total}'), { n, total: of }];
    default:
      return [msg('Payment {n} of {total}'), { n, total: of }];
  }
}

/** "Members pay every week; the pot goes out every 4 weeks." */
export function potCycle(frequency: string, k: number): Words {
  if (k <= 1) return [msg('The pot goes out after every payment.')];
  switch (frequency) {
    case 'DAILY':
      return [msg('Members pay every day; the pot goes out every {n} days.'), { n: k }];
    case 'WEEKLY':
      return [msg('Members pay every week; the pot goes out every {n} weeks.'), { n: k }];
    case 'BIWEEKLY':
      return [msg('Members pay every two weeks; the pot goes out every {n} weeks.'), { n: 2 * k }];
    default:
      return [msg('Members pay every month; the pot goes out every {n} months.'), { n: k }];
  }
}

/** The pot-goes-out choices for one rhythm: short labels for a picker. */
export function potEveryLabel(frequency: string, k: number): Words {
  if (k <= 1) return [msg('With each payment')];
  switch (frequency) {
    case 'DAILY':
      return [msg('Every {n} days'), { n: k }];
    case 'WEEKLY':
      return [msg('Every {n} weeks'), { n: k }];
    case 'BIWEEKLY':
      return [msg('Every {n} weeks'), { n: 2 * k }];
    default:
      return [msg('Every {n} months'), { n: k }];
  }
}

/**
 * "This week's pot is full", by how long one pot takes to fill: the payout cycle, not how often
 * members pay (weekly payments, a pot every 4 weeks: "This month's pot is full").
 */
export function fullTitle(frequency: string | undefined, k = 1): string {
  const days = { DAILY: 1, WEEKLY: 7, BIWEEKLY: 14, MONTHLY: 30 }[frequency ?? ''] ?? 0;
  const span = days * Math.max(1, k);
  if (span === 1) return msg('Today’s pot is full');
  if (span === 7) return msg('This week’s pot is full');
  if (span >= 28 && span <= 35) return msg('This month’s pot is full');
  if (span === 360) return msg('This year’s pot is full');
  return msg('This round’s pot is full');
}

/** "Round 3", or "Round 3 · Week 2 of 4" when members pay several times a round. */
export function roundAndPayment(
  t: (text: string, vars?: Record<string, string | number>) => string,
  o: { roundNumber: number; installmentNumber?: number; paymentsPerRound?: number; frequency?: string },
): string {
  const round = t('Round {n}', { n: o.roundNumber });
  const k = o.paymentsPerRound ?? 1;
  if (k <= 1) return round;
  return `${round} · ${t(...paymentOfRound(o.frequency ?? '', o.installmentNumber ?? 1, k))}`;
}
