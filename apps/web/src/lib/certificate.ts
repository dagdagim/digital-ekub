import { msg } from '@/i18n/translate';
/** The certificate number and the tag from its QR link (the API checks both again). */
export const CERT_NUMBER = /^[A-Z0-9-]{4,30}$/;
export const CERT_TAG = /^[0-9a-f]{16}$/;

/** `1234.5` → `1,234.50 birr`. Money stays a decimal string: never parsed into a float. */
export function birr(amount: string): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(amount.trim());
  if (!m) return `${amount} birr`;
  const whole = m[2]!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const cents = (m[3] ?? '').padEnd(2, '0').slice(0, 2);
  return `${m[1]}${whole}.${cents} birr`;
}

export const IDENTITY_TEXT: Record<string, string> = {
  FAYDA_VERIFIED: msg('Identity checked with a Fayda ID or passport'),
  BASIC: msg('Identity checked with an ID document'),
  PHONE_ONLY: msg('Phone number checked; no ID document'),
};

export const FREQUENCY_TEXT: Record<string, string> = {
  DAILY: msg('daily'),
  WEEKLY: msg('weekly'),
  BIWEEKLY: msg('every two weeks'),
  MONTHLY: msg('monthly'),
};
