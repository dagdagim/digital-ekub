import type { PaymentStatus } from '@prisma/client';
import type { ProviderStatus } from '../infrastructure/providers/provider.port';

/** docs/09 §3. Statuses only move forward; contradictions go to humans. */
export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  CREATED: ['PENDING_PROVIDER', 'FAILED', 'SUCCEEDED', 'NEEDS_REVIEW', 'EXPIRED'],
  PENDING_PROVIDER: ['SUCCEEDED', 'FAILED', 'EXPIRED', 'CANCELLED', 'NEEDS_REVIEW'],
  SUCCEEDED: ['REVERSED', 'NEEDS_REVIEW'],
  FAILED: ['NEEDS_REVIEW'],
  EXPIRED: ['NEEDS_REVIEW'],
  CANCELLED: ['NEEDS_REVIEW'],
  REVERSED: [],
  NEEDS_REVIEW: ['SUCCEEDED', 'FAILED'],
};

export const ACTIVE_PAYMENT: PaymentStatus[] = ['CREATED', 'PENDING_PROVIDER'];

export function canMove(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

/** What applying verified provider evidence means for the business. */
export type PaymentEffect =
  | 'NONE'
  /** Verified success with matching amount: settle the purpose (contribution, invoice, payout). */
  | 'SUCCEEDED'
  /** Verified definitive failure: release whatever the payment held (obligation, reservation). */
  | 'FAILED'
  | 'EXPIRED'
  /** Real money arrived but cannot be applied automatically: post to suspense. */
  | 'SUSPENSE_AMOUNT_MISMATCH'
  | 'SUSPENSE_LATE_SUCCESS'
  /** Provider reversed a success (chargeback / disbursement returned). */
  | 'REVERSED'
  /** Authoritative evidence contradicts a terminal state: needs a human, no money effect. */
  | 'CONTRADICTION';

export interface Decision {
  to: PaymentStatus | null;
  effect: PaymentEffect;
}

export interface VerifiedEvidence {
  /** From a server-initiated, authenticated status query. */
  status: ProviderStatus;
  /** Provider amount/currency/reference match ours. */
  matches: boolean;
}

/**
 * The single decision table for provider evidence (docs/07 §3, docs/09 §3). Pure: the caller
 * applies the transition, events, ledger and domain effects in one transaction.
 */
export function decide(current: PaymentStatus, evidence: VerifiedEvidence): Decision {
  const { status, matches } = evidence;
  switch (current) {
    case 'CREATED':
    case 'PENDING_PROVIDER':
      if (status === 'SUCCEEDED') {
        return matches
          ? { to: 'SUCCEEDED', effect: 'SUCCEEDED' }
          : { to: 'NEEDS_REVIEW', effect: 'SUSPENSE_AMOUNT_MISMATCH' };
      }
      if (status === 'FAILED') return { to: 'FAILED', effect: 'FAILED' };
      if (status === 'EXPIRED') return { to: 'EXPIRED', effect: 'EXPIRED' };
      if (status === 'REVERSED') return { to: 'NEEDS_REVIEW', effect: 'CONTRADICTION' };
      return { to: current === 'CREATED' ? 'PENDING_PROVIDER' : null, effect: 'NONE' };
    case 'SUCCEEDED':
      if (status === 'REVERSED') return { to: 'REVERSED', effect: 'REVERSED' };
      if (status === 'FAILED' || status === 'EXPIRED') return { to: 'NEEDS_REVIEW', effect: 'CONTRADICTION' };
      return { to: null, effect: 'NONE' };
    case 'FAILED':
    case 'EXPIRED':
    case 'CANCELLED':
      // Late success: real money the platform now holds. Never auto-settle.
      if (status === 'SUCCEEDED') return { to: 'NEEDS_REVIEW', effect: 'SUSPENSE_LATE_SUCCESS' };
      return { to: null, effect: 'NONE' };
    case 'REVERSED':
    case 'NEEDS_REVIEW':
      return { to: null, effect: 'NONE' };
  }
}

/** A webhook's claim that conflicts with what we hold (recorded as a risk signal, never applied). */
export function claimContradicts(current: PaymentStatus, claimed: ProviderStatus): boolean {
  if (current === 'SUCCEEDED') return claimed === 'FAILED' || claimed === 'EXPIRED';
  if (current === 'FAILED' || current === 'EXPIRED') return claimed === 'SUCCEEDED';
  return false;
}
