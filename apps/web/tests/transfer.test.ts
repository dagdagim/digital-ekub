import { describe, expect, it } from 'vitest';
import {
  cleanReference,
  featuredTotal,
  fromSantim,
  localNow,
  toSantim,
  TRANSFER_ERRORS,
} from '../src/lib/transfer';

describe('paying by transfer', () => {
  it('works out amounts exactly, never with floats', () => {
    expect(toSantim('50.00')).toBe(5000n);
    expect(toSantim('0.1')).toBe(10n);
    expect(toSantim('12,000')).toBeNull();
    expect(fromSantim(123456n)).toBe('1234.56');
    expect(featuredTotal('0.10', 3)).toBe('0.30');
    expect(featuredTotal('49.99', 30)).toBe('1499.70');
    expect(featuredTotal('50.00', 0)).toBeNull();
  });

  it('gives the browser a local date-time for now', () => {
    expect(localNow(new Date('2027-01-02T08:30:45Z'))).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it('cleans transaction IDs as banks print them', () => {
    expect(cleanReference('  FT 2501 ABCD  ')).toBe('FT2501ABCD');
  });

  it('explains every refusal of a reported transfer', () => {
    for (const code of [
      'PROOF_REQUIRED',
      'AMOUNT_MISMATCH',
      'TRANSACTION_ID_ALREADY_USED',
      'SCREENSHOT_ALREADY_USED',
      'PAYMENT_ALREADY_IN_PROGRESS',
    ])
      expect(TRANSFER_ERRORS[code]).toBeTruthy();
  });
});
