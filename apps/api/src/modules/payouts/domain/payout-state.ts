import type { PayoutRequestStatus, PayoutStatus } from '@prisma/client';
import { InvariantViolation } from '../../../common/errors/app-error';

/** docs/07 §4.2–4.4. CONFIRMED only from verified provider status or the recipient's confirmation. */
export const PAYOUT_TRANSITIONS: Record<PayoutStatus, PayoutStatus[]> = {
  QUEUED: ['SUBMITTED', 'CONFIRMED', 'FAILED', 'NEEDS_REVIEW'],
  SUBMITTED: ['CONFIRMED', 'FAILED', 'NEEDS_REVIEW'],
  AWAITING_RECIPIENT_CONFIRMATION: ['CONFIRMED', 'NEEDS_REVIEW'],
  NEEDS_REVIEW: ['CONFIRMED', 'FAILED'],
  CONFIRMED: ['REVERSED'],
  FAILED: [],
  REVERSED: [],
};

export const REQUEST_TRANSITIONS: Record<PayoutRequestStatus, PayoutRequestStatus[]> = {
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['EXECUTING', 'FAILED'],
  EXECUTING: ['COMPLETED', 'FAILED'],
  // A provider reversal frees the round for a new request.
  COMPLETED: ['FAILED'],
  REJECTED: [],
  CANCELLED: [],
  FAILED: [],
};

export function assertPayoutMove(from: PayoutStatus, to: PayoutStatus): void {
  if (!PAYOUT_TRANSITIONS[from].includes(to))
    throw new InvariantViolation(`illegal payout transition ${from} → ${to}`);
}

export function assertRequestMove(from: PayoutRequestStatus, to: PayoutRequestStatus): void {
  if (!REQUEST_TRANSITIONS[from].includes(to)) {
    throw new InvariantViolation(`illegal payout request transition ${from} → ${to}`);
  }
}
