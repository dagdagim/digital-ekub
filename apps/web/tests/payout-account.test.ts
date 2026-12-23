import { describe, expect, it } from 'vitest';
import { checkAccount } from '@/lib/payout-account';

const holder = 'Abebe Kebede';

describe('payout account answers', () => {
  it('accepts a phone number for a wallet and an account number for a bank', () => {
    for (const number of ['0911 234 567', '+251911234567', '911234567', '0711234567'])
      expect(checkAccount({ provider: 'TELEBIRR', number, holder }), number).toEqual({});
    expect(checkAccount({ provider: 'BANK:CBE', number: '1000 2815 13536', holder })).toEqual({});
    expect(checkAccount({ provider: 'BANK:AWASH', number: '01320811436100', holder })).toEqual({});
  });

  it('points a CBE account number typed for CBE Birr to the bank', () => {
    expect(checkAccount({ provider: 'CBE_BIRR', number: '1000281513536', holder }).number).toMatch(
      /Commercial Bank of Ethiopia/,
    );
  });

  it('says what each kind of account needs', () => {
    expect(checkAccount({ provider: 'TELEBIRR', number: '1000281513536', holder }).number).toMatch(/phone/);
    expect(checkAccount({ provider: 'BANK:DASHEN', number: '0911234567', holder }).number).toMatch(
      /account number/,
    );
    expect(Object.keys(checkAccount({ provider: '', number: '', holder: '' }))).toEqual([
      'provider',
      'number',
      'holder',
    ]);
  });
});
