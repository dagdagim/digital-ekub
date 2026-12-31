import type { FeeRate } from '../../../common/domain/platform-fees';
import { agreementText, commissionWords, organizerAgreementHash, percentOf } from './organizer-agreement';

const rate = (over: Partial<FeeRate> = {}): FeeRate => ({
  scheduleId: '00000000-0000-7000-8000-000000000001',
  code: 'PAYOUT_SERVICE_FEE',
  version: 1,
  calculation: 'BASIS_POINTS',
  basisPoints: 250,
  fixedAmount: null,
  minAmount: null,
  maxAmount: null,
  disclosure: { en: '', am: '' },
  ...over,
});

describe('organizer agreement', () => {
  it('writes basis points as a plain percentage', () => {
    expect(percentOf(250)).toBe('2.5');
    expect(percentOf(1000)).toBe('10');
    expect(percentOf(125)).toBe('1.25');
    expect(percentOf(5)).toBe('0.05');
    expect(percentOf(10)).toBe('0.1');
    expect(percentOf(0)).toBe('0');
  });

  it('says the commission in each language, with a fixed part, floor and cap', () => {
    expect(commissionWords(rate(), 'en')).toBe('2.5%');
    expect(commissionWords(rate({ fixedAmount: '1000' }), 'en')).toBe('2.5% plus 10 birr');
    expect(commissionWords(rate({ fixedAmount: '1000' }), 'am')).toBe('2.5% እና 10 ብር');
    expect(commissionWords(rate({ basisPoints: 0, fixedAmount: '2550' }), 'om')).toBe('qarshii 25.50');
    expect(commissionWords(rate({ minAmount: '500', maxAmount: '100000' }), 'en')).toBe(
      '2.5% (at least 5 birr, at most 1,000 birr)',
    );
  });

  it('has no commission when there is no rate, or a zero one', () => {
    expect(commissionWords(null, 'en')).toBeNull();
    expect(commissionWords(rate({ basisPoints: 0 }), 'en')).toBeNull();
    expect(agreementText(null, 'en').clauses[1]).toMatch(/no commission/);
  });

  it('puts the rate in the text of every language', () => {
    for (const l of ['en', 'am', 'om'] as const) {
      const text = agreementText(rate({ basisPoints: 300 }), l);
      expect(text.title.length).toBeGreaterThan(10);
      expect(text.clauses).toHaveLength(6);
      expect(text.clauses[1]).toContain('3%');
    }
  });

  it('changes its hash when the rate changes, and only then', () => {
    const base = organizerAgreementHash(rate());
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(organizerAgreementHash(rate())).toBe(base);
    // A new schedule at the same rate is the same terms: nobody has to accept again.
    expect(
      organizerAgreementHash(rate({ scheduleId: '00000000-0000-7000-8000-000000000002', version: 2 })),
    ).toBe(base);
    expect(organizerAgreementHash(rate({ basisPoints: 300 }))).not.toBe(base);
    expect(organizerAgreementHash(rate({ maxAmount: '100000' }))).not.toBe(base);
    expect(organizerAgreementHash(null)).not.toBe(base);
  });
});
