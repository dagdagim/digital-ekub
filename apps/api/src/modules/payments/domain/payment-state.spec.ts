import type { PaymentStatus } from '@prisma/client';
import fc from 'fast-check';
import type { ProviderStatus } from '../infrastructure/providers/provider.port';
import { canMove, claimContradicts, decide, PAYMENT_TRANSITIONS } from './payment-state';

const STATUSES = Object.keys(PAYMENT_TRANSITIONS) as PaymentStatus[];
const EVIDENCE: ProviderStatus[] = ['PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'REVERSED', 'UNKNOWN'];

describe('payment decision table', () => {
  it('verified success settles; a wrong amount goes to review with suspense (PAY-01, PAY-05)', () => {
    expect(decide('PENDING_PROVIDER', { status: 'SUCCEEDED', matches: true })).toEqual({
      to: 'SUCCEEDED',
      effect: 'SUCCEEDED',
    });
    expect(decide('PENDING_PROVIDER', { status: 'SUCCEEDED', matches: false })).toEqual({
      to: 'NEEDS_REVIEW',
      effect: 'SUSPENSE_AMOUNT_MISMATCH',
    });
  });

  it('pending evidence changes nothing (PAY-08)', () => {
    expect(decide('PENDING_PROVIDER', { status: 'PENDING', matches: true })).toEqual({
      to: null,
      effect: 'NONE',
    });
    expect(decide('PENDING_PROVIDER', { status: 'UNKNOWN', matches: false })).toEqual({
      to: null,
      effect: 'NONE',
    });
  });

  it('a success never regresses on later failure evidence (PAY-09)', () => {
    expect(decide('SUCCEEDED', { status: 'SUCCEEDED', matches: true })).toEqual({ to: null, effect: 'NONE' });
    expect(decide('SUCCEEDED', { status: 'FAILED', matches: true })).toEqual({
      to: 'NEEDS_REVIEW',
      effect: 'CONTRADICTION',
    });
    expect(claimContradicts('SUCCEEDED', 'FAILED')).toBe(true);
  });

  it('late success after failure or expiry is never auto-settled (PAY-10)', () => {
    for (const s of ['FAILED', 'EXPIRED', 'CANCELLED'] as PaymentStatus[]) {
      expect(decide(s, { status: 'SUCCEEDED', matches: true })).toEqual({
        to: 'NEEDS_REVIEW',
        effect: 'SUSPENSE_LATE_SUCCESS',
      });
    }
  });

  it('every decided transition is allowed by the state machine (property)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...STATUSES),
        fc.constantFrom(...EVIDENCE),
        fc.boolean(),
        (current, status, matches) => {
          const d = decide(current, { status, matches });
          if (d.to !== null) expect(canMove(current, d.to)).toBe(true);
          if (d.effect === 'SUCCEEDED') expect(matches && status === 'SUCCEEDED').toBe(true);
        },
      ),
    );
  });

  it('terminal-for-automation states are only left through review', () => {
    for (const s of ['SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED'] as PaymentStatus[]) {
      for (const e of EVIDENCE) {
        const d = decide(s, { status: e, matches: true });
        if (d.to) expect(['NEEDS_REVIEW', 'REVERSED']).toContain(d.to);
      }
    }
    expect(PAYMENT_TRANSITIONS.REVERSED).toEqual([]);
  });
});
