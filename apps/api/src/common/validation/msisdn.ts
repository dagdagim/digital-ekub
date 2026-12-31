import { PhoneNumber } from '../phone/phone-number';

/**
 * For DTOs: a wallet number as people type it (0911 234 567, 911234567, +251…) becomes
 * +2519XXXXXXXX; anything else is returned unchanged, for the validator to refuse.
 */
export function ethiopianMsisdn(raw: unknown): unknown {
  try {
    return PhoneNumber.parse(raw).e164;
  } catch {
    return raw;
  }
}

export const MSISDN = /^\+251[79]\d{8}$/;
