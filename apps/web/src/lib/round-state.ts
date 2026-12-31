import { msg } from '@/i18n/translate';
import type { Data } from '@/lib/api';

type Obligation = Data<'/api/v1/contributions'>['data'][number];

/** Where a round's payment stands, in the member's words. One of these per screen. */
export type RoundState = 'soon' | 'due' | 'late' | 'sending' | 'waiting' | 'refused' | 'paid';

export function roundState(
  c: Pick<Obligation, 'status' | 'isLate' | 'settledAt' | 'settlement'>,
): RoundState {
  if (c.settledAt || c.status === 'SETTLED' || c.status === 'WAIVED') return 'paid';
  if (c.status === 'SCHEDULED') return 'soon';
  if (c.settlement?.status === 'PENDING_ATTESTATION') return 'waiting';
  if (c.status === 'PROCESSING') return 'sending';
  if (c.settlement?.status === 'REJECTED') return 'refused';
  return c.isLate || c.status === 'OVERDUE' || c.status === 'DEFAULTED' ? 'late' : 'due';
}

export const STATE_LABEL: Record<RoundState, string> = {
  soon: msg('Coming up'),
  due: msg('To pay'),
  late: msg('Late'),
  sending: msg('Paying'),
  waiting: msg('Being checked'),
  refused: msg('Not accepted'),
  paid: msg('Paid'),
};
