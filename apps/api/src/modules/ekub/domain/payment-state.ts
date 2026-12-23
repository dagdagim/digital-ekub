import type { ObligationStatus } from '@prisma/client';

/**
 * What a member sees next to each name in a round, in plain words. The obligation statuses stay
 * the system's truth; every client shows this one label so web, mobile and admin agree.
 */
export const PAYMENT_STATES = ['PAID', 'CHECKING', 'LATE', 'DUE', 'UPCOMING', 'EXCUSED'] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];

export function paymentState(status: ObligationStatus): PaymentState | null {
  switch (status) {
    case 'SETTLED':
      return 'PAID';
    case 'PROCESSING': // recorded or in flight, waiting for the organizer, staff or provider
      return 'CHECKING';
    case 'OVERDUE':
    case 'DEFAULTED':
      return 'LATE';
    case 'DUE':
      return 'DUE';
    case 'SCHEDULED':
      return 'UPCOMING';
    case 'WAIVED':
      return 'EXCUSED';
    case 'CANCELLED':
      return null;
  }
}

export type StateCounts = Record<'paid' | 'checking' | 'late' | 'due', number>;

export function stateCounts(rows: Array<{ status: ObligationStatus; count: number }>): StateCounts {
  const out: StateCounts = { paid: 0, checking: 0, late: 0, due: 0 };
  for (const r of rows) {
    const s = paymentState(r.status);
    if (s === 'PAID' || s === 'EXCUSED') out.paid += r.count;
    else if (s === 'CHECKING') out.checking += r.count;
    else if (s === 'LATE') out.late += r.count;
    else if (s === 'DUE' || s === 'UPCOMING') out.due += r.count;
  }
  return out;
}
