import { formatEthiopian, toEthiopian } from './ethiopian-date';

describe('Ethiopian calendar', () => {
  it.each([
    // Enkutatash (new year): 11 September, or 12 September before a Gregorian leap year.
    [2026, 9, 11, { year: 2019, month: 1, day: 1 }],
    [2027, 9, 12, { year: 2020, month: 1, day: 1 }],
    [2023, 9, 12, { year: 2016, month: 1, day: 1 }],
    // Genna (Christmas, 7 January) is Tahsas 29, or Tahsas 28 after an Ethiopian leap year.
    [2025, 1, 7, { year: 2017, month: 4, day: 29 }],
    [2024, 1, 7, { year: 2016, month: 4, day: 28 }],
    // Pagume 6 in an Ethiopian leap year, the day before Enkutatash 2016.
    [2023, 9, 11, { year: 2015, month: 13, day: 6 }],
    [2026, 12, 13, { year: 2019, month: 4, day: 4 }],
  ])('%i-%i-%i', (y, m, d, expected) => {
    expect(toEthiopian(y, m, d)).toEqual(expected);
  });

  it('formats an instant in Addis Ababa local time', () => {
    // 21:30Z on 10 Sep 2026 is 00:30 on 11 Sep in Addis Ababa (UTC+3): already the new year.
    expect(formatEthiopian(new Date('2026-09-10T21:30:00Z'))).toBe('Meskerem 1, 2019 · 00:30');
  });
});
