import { deliverAt, formatAmount, formatDate, parseQuietHours } from './schedule';

describe('quiet hours', () => {
  const quiet = parseQuietHours('21-7')!;

  it('parses and rejects specs', () => {
    expect(quiet).toEqual({ startHour: 21, endHour: 7 });
    expect(parseQuietHours('')).toBeNull();
    expect(parseQuietHours('7-7')).toBeNull();
    expect(parseQuietHours('25-3')).toBeNull();
  });

  it('delivers at once outside the window (Addis Ababa time, UTC+3)', () => {
    const now = new Date('2026-12-13T09:00:00Z'); // 12:00 EAT
    expect(deliverAt(now, quiet)).toEqual(now);
    expect(deliverAt(now, null)).toEqual(now);
  });

  it('defers to 07:00 EAT the next morning when the window wraps midnight', () => {
    expect(deliverAt(new Date('2026-12-13T19:30:00Z'), quiet).toISOString()).toBe('2026-12-14T04:00:00.000Z'); // 22:30 EAT
    expect(deliverAt(new Date('2026-12-13T23:15:00Z'), quiet).toISOString()).toBe('2026-12-14T04:00:00.000Z'); // 02:15 EAT
  });

  it('treats the end hour as outside the window', () => {
    const atEnd = new Date('2026-12-14T04:00:00Z'); // 07:00 EAT
    expect(deliverAt(atEnd, quiet)).toEqual(atEnd);
  });

  it('handles a same-day window', () => {
    const lunch = parseQuietHours('12-14')!;
    expect(deliverAt(new Date('2026-12-13T09:30:00Z'), lunch).toISOString()).toBe('2026-12-13T11:00:00.000Z');
  });
});

describe('formatting', () => {
  it('formats amounts with grouping', () => {
    expect(formatAmount(150_000n)).toBe('1,500.00 ETB');
    expect(formatAmount(123_456_789_05n)).toBe('123,456,789.05 ETB');
    expect(formatAmount(5n)).toBe('0.05 ETB');
  });

  it('uses Addis Ababa time in English', () => {
    expect(formatDate(new Date('2026-12-13T21:30:00Z'), 'en')).toContain('14 Dec 2026');
  });
});
