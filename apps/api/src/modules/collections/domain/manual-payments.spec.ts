import { referenceKey } from '../../../common/domain/pay-to';
import { starsOf, trustOf } from '../../../common/domain/trust';
import { AppError } from '../../../common/errors/app-error';
import { attesterRole, counterpartyFor } from '../../contributions/domain/attesters';
import { drawPositions } from '../../ekub/domain/draw';
import { mergeRules, validateRules } from '../../ekub/domain/rules';
import { VALID_RULES } from '../../ekub/domain/rules.spec';
import { textFor } from '../../notifications/domain/catalog';
import { renderCriticalSms } from '../../notifications/domain/sms-templates';
import { normaliseAccount } from '../application/company-accounts.service';

const CTX = {
  today: '2027-01-10',
  minAmount: 1_000n,
  maxAmount: 50_000_000n,
  maxMembersLimit: 50,
  maxLateFeeBps: 1000,
  operatingMode: 'TRACKING' as const,
  requireFutureStart: true,
};
const fieldsOf = (fn: () => void) => {
  try {
    fn();
  } catch (e) {
    return ((e as AppError).errors ?? []).map((f) => `${f.field}:${f.code}`);
  }
  return [];
};
const PAY_TO = {
  payoutAccountId: '0190a0a0-0000-7000-8000-000000000001',
  providerCode: 'TELEBIRR',
  accountMasked: '+2519****4567',
  accountName: 'Abebe Kebede',
};

describe('who manages the money', () => {
  const base = {
    payerUserId: 'payer',
    organizerUserId: 'org',
    recipientUserId: 'rcpt',
    activeMemberUserIds: ['payer', 'org', 'rcpt'],
    recordedAt: new Date('2027-01-01T00:00:00Z'),
    now: new Date('2027-03-01T00:00:00Z'), // long past escalation
    escalationDays: 7,
  };

  it('company-managed payments are confirmed by staff only, never by a member or the organizer', () => {
    const ctx = { ...base, collector: 'COMPANY' as const };
    expect(counterpartyFor(ctx)).toEqual({ userId: null, role: 'PLATFORM' });
    for (const u of ['org', 'rcpt', 'payer', 'someone']) expect(attesterRole(ctx, u)).toBeNull();
  });

  it('organizer-managed payments are confirmed by the organizer', () => {
    expect(attesterRole({ ...base, collector: 'ORGANIZER' as const }, 'org')).toBe('ORGANIZER');
  });

  it('an organizer-managed Ekub needs a receiving account before it starts', () => {
    const spec = mergeRules(null, { ...VALID_RULES, contributionCollector: 'ORGANIZER' });
    expect(fieldsOf(() => validateRules(spec, CTX))).toEqual(['rules.payTo:REQUIRED']);
    const withAccount = mergeRules(null, {
      ...VALID_RULES,
      contributionCollector: 'ORGANIZER',
      payTo: PAY_TO,
    });
    expect(fieldsOf(() => validateRules(withAccount, CTX))).toEqual([]);
  });

  it('a running Ekub from before receiving accounts keeps working', () => {
    const spec = mergeRules(null, { ...VALID_RULES, contributionCollector: 'ORGANIZER' });
    expect(fieldsOf(() => validateRules(spec, { ...CTX, requireFutureStart: false }))).toEqual([]);
  });

  it('a company-managed Ekub needs an approved company account', () => {
    const spec = mergeRules(null, { ...VALID_RULES, contributionCollector: 'COMPANY' });
    expect(fieldsOf(() => validateRules(spec, { ...CTX, companyAccountActive: false }))).toEqual([
      'rules.contributionCollector:COMPANY_ACCOUNT_NOT_SET',
    ]);
    expect(fieldsOf(() => validateRules(spec, { ...CTX, companyAccountActive: true }))).toEqual([]);
  });

  it('the receiving account is dropped when someone else manages the money', () => {
    const spec = mergeRules(null, { ...VALID_RULES, contributionCollector: 'COMPANY', payTo: PAY_TO });
    expect(spec.payTo).toBeUndefined();
  });
});

describe('transaction IDs', () => {
  it('compare the same however they are typed, per wallet or bank', () => {
    expect(referenceKey('TELEBIRR', 'abc-123 45')).toBe('TELEBIRR:ABC12345');
    expect(referenceKey('TELEBIRR', ' ABC12345 ')).toBe('TELEBIRR:ABC12345');
    expect(referenceKey('BANK:CBE', 'FT24 001.22/9')).toBe('BANK:CBE:FT24001229');
    expect(referenceKey('TELEBIRR', 'ABC12345')).not.toBe(referenceKey('CBE_BIRR', 'ABC12345'));
  });

  it('too short or missing references are not comparable', () => {
    expect(referenceKey('TELEBIRR', 'a-1')).toBeNull();
    expect(referenceKey('TELEBIRR', '')).toBeNull();
    expect(referenceKey('TELEBIRR', undefined)).toBeNull();
  });
});

describe('company accounts', () => {
  it('wallets need an Ethiopian mobile number and are shown masked', () => {
    expect(normaliseAccount('TELEBIRR', '0911 234 567')).toEqual({
      identifier: '+251911234567',
      masked: '+2519****4567',
    });
    expect(() => normaliseAccount('TELEBIRR', '1000281513536')).toThrow(AppError);
  });

  it('banks need 8 to 20 digits', () => {
    expect(normaliseAccount('BANK:CBE', '1000-2815-13536')).toEqual({
      identifier: '1000281513536',
      masked: '****3536',
    });
    expect(() => normaliseAccount('BANK:CBE', '12345')).toThrow(AppError);
    expect(() => normaliseAccount('PAYPAL', '12345678')).toThrow(AppError);
  });
});

describe('trust score', () => {
  it('is new until something comes due', () => {
    expect(trustOf(0, 0, 0)).toEqual({
      score: null,
      stars: null,
      level: 'NEW',
      onTime: 0,
      late: 0,
      missed: 0,
      trustedPayer: false,
    });
  });

  it('counts on time fully, late half and missed not at all', () => {
    expect(trustOf(9, 1, 0).score).toBe(95);
    expect(trustOf(9, 1, 0).level).toBe('EXCELLENT');
    expect(trustOf(3, 1, 0).level).toBe('GOOD'); // 88
    expect(trustOf(1, 1, 0)).toMatchObject({ score: 75, level: 'GOOD' }); // the GOOD boundary
    expect(trustOf(1, 2, 0)).toMatchObject({ score: 67, level: 'FAIR' });
    expect(trustOf(1, 0, 1).score).toBe(50);
    expect(trustOf(0, 0, 3).level).toBe('LOW');
  });

  it('shows the score as 5 stars, in half stars', () => {
    expect(starsOf(100)).toBe(5);
    expect(starsOf(95)).toBe(5);
    expect(starsOf(90)).toBe(4.5);
    expect(starsOf(75)).toBe(4);
    expect(starsOf(50)).toBe(2.5);
    expect(starsOf(4)).toBe(0);
    expect(starsOf(0)).toBe(0);
  });

  it('gains stars with each on-time payment and loses them with each late one', () => {
    const start = trustOf(4, 1, 0).stars!; // 90: 4½
    expect(trustOf(5, 1, 0).stars!).toBeGreaterThanOrEqual(start); // one more on time: 92
    expect(trustOf(19, 1, 0).stars).toBe(5); // 98
    expect(trustOf(4, 2, 0).stars!).toBeLessThan(start); // one more late: 83, 4
    expect(trustOf(4, 1, 1).score!).toBeLessThan(trustOf(4, 2, 0).score!); // missed costs more than late
  });

  it('shows the trusted payer badge for the levels an admin chose', () => {
    expect(trustOf(9, 1, 0).trustedPayer).toBe(true); // EXCELLENT, the default
    expect(trustOf(3, 1, 0).trustedPayer).toBe(false); // GOOD
    expect(trustOf(3, 1, 0, ['EXCELLENT', 'GOOD']).trustedPayer).toBe(true);
    expect(trustOf(0, 0, 0, ['EXCELLENT', 'GOOD', 'FAIR']).trustedPayer).toBe(false); // NEW never
  });
});

describe('the draw', () => {
  const seed = 'ab'.repeat(32);
  const entries = [
    { membershipId: 'm-1', displayName: 'Abebe' },
    { membershipId: 'm-2', displayName: 'Bekele' },
    { membershipId: 'm-3', displayName: 'Chaltu' },
  ];

  it('gives every member exactly one of the free turns', () => {
    const r = drawPositions(seed, entries, [3, 1, 2]);
    expect(r.map((x) => x.position).sort()).toEqual([1, 2, 3]);
    expect(new Set(r.map((x) => x.membershipId)).size).toBe(3);
  });

  it('anyone with the seed gets the same result, whatever order the list is in', () => {
    const a = drawPositions(seed, entries, [1, 2, 3]);
    const b = drawPositions(seed, [...entries].reverse(), [1, 2, 3]);
    expect(b).toEqual(a);
  });

  it('a different seed gives an independent result', () => {
    const results = new Set(
      ['01', '02', '03', '04', '05', '06'].map((s) =>
        drawPositions(s.repeat(32), entries, [1, 2, 3])
          .map((x) => x.membershipId)
          .join(),
      ),
    );
    expect(results.size).toBeGreaterThan(1);
  });
});

describe('Afaan Oromo', () => {
  it('picks the text in the reader language', () => {
    const text = { en: 'Hello', am: 'ሰላም', om: 'Akkam' };
    expect(textFor(text, 'om')).toBe('Akkam');
    expect(textFor(text, 'am')).toBe('ሰላም');
    expect(textFor(text, 'en')).toBe('Hello');
  });

  it('sign-in codes and security SMS are sent in Afaan Oromo', () => {
    expect(renderCriticalSms('OTP_CODE', 'om', { code: '123456', minutes: '5' })).toContain('123456');
    expect(renderCriticalSms('ALREADY_REGISTERED', 'om')).toContain('Digital Ekub');
    expect(renderCriticalSms('SECURITY_PIN_CHANGED', 'om')).toContain('PIN keessan');
    const invite = { organizer: 'Abebe', group: 'Merkato', link: 'https://x.test/i/abc' };
    expect(renderCriticalSms('INVITATION_DIRECT', 'om', invite)).toContain('affeereera');
  });
});
