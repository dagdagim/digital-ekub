/** Paying Digital Ekub by bank or wallet transfer: plain words and exact amounts (never floats). */
import { msg } from '@/i18n/translate';

export const PURPOSE_TEXT: Record<string, string> = {
  SUBSCRIPTION_INVOICE: msg('Plan'),
  FEATURED_LISTING: msg('Featured listing'),
};

export const TRANSFER_STATUS: Record<string, string> = {
  PENDING: msg('Being checked'),
  APPROVED: msg('Received'),
  REJECTED: msg('Not accepted'),
};

/** Error codes the "I sent it" form explains in its own words. */
export const TRANSFER_ERRORS: Record<string, string> = {
  PROOF_REQUIRED: msg('Add the transaction ID from the SMS or receipt, or a screenshot of the transfer.'),
  AMOUNT_MISMATCH: msg('The amount must be exactly what is due.'),
  TRANSACTION_ID_ALREADY_USED: msg('This transaction ID was already used for another payment.'),
  SCREENSHOT_ALREADY_USED: msg('This screenshot was already used for another payment.'),
  PAYMENT_ALREADY_IN_PROGRESS: msg('We are already checking a transfer for this. Wait for our answer.'),
  INVOICE_NOT_PAYABLE: msg('This can no longer be paid. Refresh the page.'),
};

/** "50.00" → 5000 santim; null for anything that is not a plain amount. */
export function toSantim(amount: string): bigint | null {
  const m = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!m) return null;
  return BigInt(m[1]!) * 100n + BigInt((m[2] ?? '').padEnd(2, '0'));
}

/** 5000 santim → "50.00". */
export function fromSantim(santim: bigint): string {
  const whole = santim / 100n;
  const cents = (santim % 100n).toString().padStart(2, '0');
  return `${whole}.${cents}`;
}

/** The featured price for some days: per-day × days, exactly. */
export function featuredTotal(perDay: string, days: number): string | null {
  const s = toSantim(perDay);
  if (s === null || !Number.isInteger(days) || days < 1) return null;
  return fromSantim(s * BigInt(days));
}

/** A <input type="datetime-local"> value for now, in the browser's time zone. */
export function localNow(now: Date = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

/** Transaction IDs as banks print them: letters, digits and dashes, without spaces. */
export function cleanReference(ref: string): string {
  return ref.trim().replace(/\s+/g, '');
}
