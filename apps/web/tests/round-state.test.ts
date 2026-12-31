import { describe, expect, it } from 'vitest';
import { roundState as stateOf } from '../src/lib/round-state';

const roundState = (o: object) => stateOf(o as Parameters<typeof stateOf>[0]);

const base = { status: 'DUE', isLate: false, settledAt: null, settlement: null };
const settlement = (status: string) => ({
  contributionId: 'c',
  status,
  evidenceClass: 'MUTUAL_ATTESTATION',
  paidAt: '2027-01-08T09:30:00.000Z',
  confirmedAt: null,
  rejectionReason: null,
});

describe('where a round payment stands', () => {
  it('names each state the member can be in', () => {
    expect(roundState({ ...base, status: 'SCHEDULED' })).toBe('soon');
    expect(roundState(base)).toBe('due');
    expect(roundState({ ...base, status: 'OVERDUE' })).toBe('late');
    expect(roundState({ ...base, isLate: true })).toBe('late');
    expect(roundState({ ...base, status: 'PROCESSING' })).toBe('sending');
    expect(roundState({ ...base, status: 'SETTLED', settledAt: '2027-01-09T11:00:00.000Z' })).toBe('paid');
  });

  it('a transfer being checked, or refused, wins over the plain due state', () => {
    expect(roundState({ ...base, status: 'PROCESSING', settlement: settlement('PENDING_ATTESTATION') })).toBe(
      'waiting',
    );
    expect(roundState({ ...base, settlement: settlement('REJECTED') })).toBe('refused');
    // A refused transfer on a late round still shows why it was refused.
    expect(roundState({ ...base, isLate: true, settlement: settlement('REJECTED') })).toBe('refused');
  });
});
