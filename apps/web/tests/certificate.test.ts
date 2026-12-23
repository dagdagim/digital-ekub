import { describe, expect, it } from 'vitest';
import { birr, CERT_NUMBER, CERT_TAG } from '@/lib/certificate';

describe('the certificate check', () => {
  it('shows amounts in birr', () => {
    expect(birr('1234.5')).toBe('1,234.50 birr');
    expect(birr('0')).toBe('0.00 birr');
    expect(birr('123456789012345.67')).toBe('123,456,789,012,345.67 birr');
    expect(birr('-50')).toBe('-50.00 birr');
  });

  it('asks the API only with a well-formed number and tag', () => {
    expect(CERT_NUMBER.test('DE-7K2M9QXH4R')).toBe(true);
    expect(CERT_NUMBER.test('DE-7K2M9QXH4R/../admin')).toBe(false);
    expect(CERT_TAG.test('0123456789abcdef')).toBe(true);
    expect(CERT_TAG.test('0123456789ABCDEF')).toBe(false);
    expect(CERT_TAG.test('')).toBe(false);
  });
});
