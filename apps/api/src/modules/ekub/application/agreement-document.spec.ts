import type { RulesSpec } from '../domain/rules';
import {
  agreementPdf,
  agreementTerms,
  birr,
  deviceName,
  docLocale,
  longDay,
  longMoment,
} from './agreement-document';

const spec = (over: Partial<RulesSpec> = {}): RulesSpec =>
  ({
    currency: 'ETB',
    contributionAmount: 500000n,
    frequency: 'DAILY',
    timezone: 'Africa/Addis_Ababa',
    maxMembers: 10,
    numberOfRounds: 10,
    startDate: '2027-01-01',
    deadlineOffsetDays: 0,
    deadlineLocalTime: '18:00',
    gracePeriodHours: 0,
    defaultAfterDays: 2,
    payoutOffsetDays: 0,
    payoutAllocationMethod: 'RANDOM_DRAW',
    contributionCollector: 'ORGANIZER',
    shortfallPolicy: 'BLOCK_UNTIL_SETTLED',
    lateFeeType: 'NONE',
    lateFeeAmount: null,
    lateFeeBasisPoints: null,
    requiresJoinApproval: true,
    minKycLevel: 'BASIC',
    membershipRequirements: {},
    cancellationPolicy: {},
    exitPolicy: { exitAfterActivation: 'NOT_ALLOWED' },
    agreementText: '',
    agreementLocale: 'en',
    ...over,
  }) as RulesSpec;

const terms = (s: RulesSpec, l: 'en' | 'am' | 'om' = 'en') => Object.fromEntries(agreementTerms(s, l));

describe('the signed copy in plain words', () => {
  it('says a deadline on the opening day plainly, never "0 days"', () => {
    for (const l of ['en', 'am', 'om'] as const) {
      const all = agreementTerms(spec(), l)
        .map(([, v]) => v)
        .join(' | ');
      expect(all).not.toMatch(/\b0 (day|hour)/);
      expect(all).not.toMatch(/ከ0|guyyaa 0|sa'aatii 0/);
    }
    expect(terms(spec())['Payment due']).toBe('The day each round opens, by 18:00 (Addis Ababa time)');
    expect(terms(spec())['Late after']).toBe('As soon as the deadline passes');
    expect(terms(spec({ deadlineOffsetDays: 1 }))['Payment due']).toBe(
      'The day after each round opens, by 18:00 (Addis Ababa time)',
    );
    expect(terms(spec({ deadlineOffsetDays: 3, gracePeriodHours: 6 }))).toMatchObject({
      'Payment due': '3 days after each round opens, by 18:00 (Addis Ababa time)',
      'Late after': '6 hours after the deadline',
    });
  });

  it('names every payout order and collector, and the late fee', () => {
    for (const method of [
      'PREDETERMINED_ROTATION',
      'ORGANIZER_MANAGED',
      'MEMBER_AGREED',
      'RANDOM_DRAW',
    ] as const) {
      for (const l of ['en', 'am', 'om'] as const) {
        expect(Object.values(terms(spec({ payoutAllocationMethod: method }), l))).not.toContain(method);
      }
    }
    for (const c of ['RECIPIENT_DIRECT', 'ORGANIZER', 'PLATFORM', 'COMPANY'] as const) {
      expect(Object.values(terms(spec({ contributionCollector: c })))).not.toContain(c);
    }
    expect(terms(spec())['Late fee']).toBe('None');
    expect(terms(spec({ lateFeeType: 'FIXED', lateFeeAmount: 1000000n }))['Late fee']).toBe(
      '10,000 birr for each late payment',
    );
    expect(terms(spec({ lateFeeType: 'BASIS_POINTS', lateFeeBasisPoints: 250 }))['Late fee']).toBe(
      '2.5% of the late payment',
    );
  });

  it('writes money, dates and devices the way people read them', () => {
    expect(birr(500000n, 'en')).toBe('5,000 birr');
    expect(birr(500050n, 'en')).toBe('5,000.50 birr');
    expect(birr(500000n, 'am')).toBe('5,000 ብር');
    expect(birr(500000n, 'om')).toBe('qarshii 5,000');
    expect(longDay('2027-01-01', 'en')).toBe('1 January 2027');
    // 22:30 UTC is already the next day in Addis Ababa.
    expect(longMoment(new Date('2026-12-30T22:30:00Z'), 'en')).toBe(
      '31 December 2026, 01:30 (Addis Ababa time)',
    );
    expect(
      deviceName(
        'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        'en',
      ),
    ).toBe('Chrome on Android');
    expect(deviceName('Dart/3.6 (dart:io)', 'en')).toBe('Digital Ekub app');
    expect(docLocale('am')).toBe('am');
    expect(docLocale(null)).toBe('en');
  });

  it('builds the PDF in each language', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    for (const locale of ['en', 'am', 'om'] as const) {
      const pdf = await agreementPdf({
        signature: {
          id: 'sig-1',
          signerName: 'አበበ ከበደ',
          agreementHash: 'a'.repeat(64),
          signedAt: new Date('2026-12-30T11:05:00Z'),
          otpVerifiedAt: new Date('2026-12-30T11:04:40Z'),
          ipHash: 'b'.repeat(64),
          idDocumentType: 'FAYDA_NATIONAL_ID',
          idNumberMasked: '••••4567',
          userAgent: null,
        } as never,
        groupName: 'New Year Ekub',
        version: 1,
        spec: spec({ agreementText: 'Pay by telebirr.' }),
        phoneMasked: '+2519****5678',
        signaturePng: png,
        face: null,
        locale,
      });
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    }
  });
});
