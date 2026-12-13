import { AppError } from '../errors/app-error';
import { Money } from './money';

describe('Money (LED-09)', () => {
  it.each([
    ['0.00', 0n],
    ['0.10', 10n],
    ['1500.00', 150000n],
    ['999999999999.99', 99999999999999n],
  ])('parses %s exactly', (input, santim) => {
    expect(Money.parse(input).santim).toBe(santim);
    expect(Money.parse(input).toDecimalString()).toBe(input);
  });

  it.each(['1.5', '1', '01.00', '-1.00', '1.000', ' 1.00', '1e3', '', '1,000.00', '1000000000000.00'])(
    'rejects malformed amount %p',
    (input) => {
      expect(() => Money.parse(input)).toThrow(AppError);
    },
  );

  it('rejects non-string input', () => {
    expect(() => Money.parse(12 as unknown as string)).toThrow(AppError);
  });

  it('adds and subtracts exactly where floats fail', () => {
    const a = Money.parse('0.10');
    const b = Money.parse('0.20');
    expect(a.add(b).toDecimalString()).toBe('0.30');
    expect(Money.parse('1.00').subtract(Money.parse('1.10')).toDecimalString()).toBe('-0.10');
  });

  it('multiplies by integers only', () => {
    expect(Money.parse('1000.00').multiply(12).toDecimalString()).toBe('12000.00');
    expect(() => Money.parse('1.00').multiply(1.5)).toThrow(TypeError);
  });

  it.each([
    ['HALF_EVEN', '0.25', 2000, '0.05'], // 0.05 exact
    ['HALF_EVEN', '0.05', 5000, '0.02'], // 2.5 santim -> 2 (even)
    ['HALF_EVEN', '0.07', 5000, '0.04'], // 3.5 -> 4 (even)
    ['HALF_UP', '0.05', 5000, '0.03'],
    ['DOWN', '0.07', 5000, '0.03'],
    ['UP', '0.05', 1, '0.01'],
  ] as const)('percentBps %s', (mode, amount, bps, expected) => {
    expect(Money.parse(amount).percentBps(bps, mode).toDecimalString()).toBe(expected);
  });

  it('allocate always sums to the whole (property)', () => {
    let seed = 42;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed;
    };
    for (let i = 0; i < 500; i++) {
      const total = Money.ofSantim(BigInt(next() % 10_000_000));
      const ratios: number[] = Array.from({ length: 1 + (next() % 12) }, () => next() % 100);
      if (!ratios.some((r) => r !== 0)) ratios[0] = 1;
      const parts = total.allocate(ratios);
      const sum = parts.reduce((acc, p) => acc.add(p), Money.zero());
      expect(sum.equals(total)).toBe(true);
      parts.forEach((p) => expect(p.isNegative()).toBe(false));
    }
  });

  it('allocate splits 100.00 three ways deterministically', () => {
    expect(
      Money.parse('100.00')
        .allocate([1, 1, 1])
        .map((m) => m.toDecimalString()),
    ).toEqual(['33.34', '33.33', '33.33']);
  });

  it('serialises to the API shape', () => {
    expect(JSON.stringify(Money.parse('12.50'))).toBe('{"amount":"12.50","currency":"ETB"}');
  });
});
