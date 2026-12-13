import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { AppError } from '../errors/app-error';

/**
 * Ethiopian mobile number in E.164 (+2519XXXXXXXX / +2517XXXXXXXX).
 * Accepts 09…, 07…, 9…, 7…, 2519…, +2519… and common separators.
 */
export class PhoneNumber {
  private constructor(readonly e164: string) {}

  static parse(input: unknown, allowedPrefixes: readonly string[] = ['9', '7']): PhoneNumber {
    const fail = () =>
      new AppError('INVALID_PHONE_NUMBER', undefined, {}, [{ field: 'phone', code: 'INVALID_PHONE_NUMBER' }]);
    if (typeof input !== 'string' || input.length > 20) throw fail();
    const cleaned = input.replace(/[\s\-().]/g, '');
    if (!/^\+?\d{9,12}$/.test(cleaned)) throw fail();

    let national: string;
    if (cleaned.startsWith('+251')) national = cleaned.slice(4);
    else if (cleaned.startsWith('251') && cleaned.length === 12) national = cleaned.slice(3);
    else if (cleaned.startsWith('0') && cleaned.length === 10) national = cleaned.slice(1);
    else if (cleaned.length === 9) national = cleaned;
    else throw fail();

    if (!/^\d{9}$/.test(national) || !allowedPrefixes.some((p) => national.startsWith(p))) throw fail();

    const parsed = parsePhoneNumberFromString(`+251${national}`);
    if (!parsed || !parsed.isValid() || parsed.getType() !== 'MOBILE') throw fail();
    return new PhoneNumber(parsed.number);
  }

  /** "+2519****4321" — for logs, UI and notifications. */
  get masked(): string {
    return maskPhone(this.e164);
  }

  toString(): string {
    return this.e164;
  }
}

export function maskPhone(e164: string): string {
  if (e164.length < 8) return '****';
  return `${e164.slice(0, 5)}****${e164.slice(-4)}`;
}
