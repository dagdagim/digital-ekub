import { describe, expect, it } from 'vitest';
import { cellText, formatMoney, humanizeCode, initials, moneyParts, sumMoney, tone } from '../src/ui/format';

describe('money', () => {
  it('always shows two decimals and groups thousands', () => {
    expect(moneyParts('2500')).toEqual({ neg: false, whole: '2,500', frac: '00' });
    expect(moneyParts('0007.125')).toEqual({ neg: false, whole: '7', frac: '125' });
    expect(formatMoney({ amount: '1234567.5', currency: 'ETB' })).toBe('1,234,567.50 ETB');
    expect(formatMoney({ amount: '-10.25', currency: 'ETB' })).toBe('-10.25 ETB');
  });

  it('sums decimal strings exactly, without floats', () => {
    const items = [
      { amount: '0.10', currency: 'ETB' },
      { amount: '0.20', currency: 'ETB' },
      { amount: '1000.05', currency: 'ETB' },
    ];
    expect(sumMoney(items)).toEqual({ amount: '1000.35', currency: 'ETB' });
    expect(sumMoney([])).toEqual({ amount: '0.00', currency: 'ETB' });
    expect(sumMoney([{ amount: '1.00', currency: 'USD' }])).toBeNull();
  });
});

describe('codes', () => {
  it('turns status codes into sentence case', () => {
    expect(humanizeCode('PENDING_CONFIRMATION')).toBe('Pending confirmation');
    expect(humanizeCode('RECRUITING')).toBe('Recruiting');
    expect(humanizeCode('L1_BASIC')).toBe('L1 basic');
    expect(humanizeCode('KEBELE_ID')).toBe('Kebele ID');
    expect(humanizeCode('KYC_REVIEW')).toBe('KYC review');
  });

  it('leaves acronyms, identifiers and ordinary text alone', () => {
    for (const v of ['CBE', 'ETB', 'AB12CD34', 'NY2Z-3KPR', 'Bole Merchants', ''])
      expect(humanizeCode(v)).toBe(v);
  });

  it('gives statuses a tone and initials for names', () => {
    expect(tone('OVERDUE')).toBe('warn');
    expect(tone('RECRUITING')).toBe('info');
    expect(initials('Selamawit Tesfaye')).toBe('ST');
  });
});

describe('cellText', () => {
  it('reads a list of plain values as a list', () => {
    expect(cellText(['KEBELE_ID', 'PASSPORT'])).toBe('KEBELE_ID, PASSPORT');
    expect(cellText([])).toBe('—');
  });
});
