import { AppError } from '../errors/app-error';

export type Currency = 'ETB';
export type RoundingMode = 'HALF_EVEN' | 'HALF_UP' | 'DOWN' | 'UP';

const DECIMAL_RE = /^(0|[1-9]\d{0,11})\.(\d{2})$/;

/**
 * Exact money value in santim (1 ETB = 100 santim). Immutable.
 * The only place in the codebase where bigint arithmetic on money is allowed.
 */
export class Money {
  private constructor(
    readonly santim: bigint,
    readonly currency: Currency = 'ETB',
  ) {}

  static zero(currency: Currency = 'ETB'): Money {
    return new Money(0n, currency);
  }

  static ofSantim(santim: bigint, currency: Currency = 'ETB'): Money {
    if (typeof santim !== 'bigint') throw new TypeError('santim must be a bigint');
    return new Money(santim, currency);
  }

  /** Parses an API decimal string with exactly two decimals, e.g. "1500.00". */
  static parse(value: string, currency: Currency = 'ETB', field = 'amount'): Money {
    const m = typeof value === 'string' ? DECIMAL_RE.exec(value) : null;
    if (!m) {
      throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field, code: 'INVALID_MONEY_FORMAT' }]);
    }
    return new Money(BigInt(m[1]!) * 100n + BigInt(m[2]!), currency);
  }

  static isValidDecimal(value: unknown): boolean {
    return typeof value === 'string' && DECIMAL_RE.test(value);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.santim + other.santim, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.santim - other.santim, this.currency);
  }

  multiply(factor: number): Money {
    if (!Number.isSafeInteger(factor)) throw new TypeError('factor must be a safe integer');
    return new Money(this.santim * BigInt(factor), this.currency);
  }

  /** this × bps / 10_000 with an explicit rounding mode. */
  percentBps(bps: number, rounding: RoundingMode = 'HALF_EVEN'): Money {
    if (!Number.isSafeInteger(bps) || bps < 0) throw new TypeError('bps must be a non-negative integer');
    return new Money(divRound(this.santim * BigInt(bps), 10_000n, rounding), this.currency);
  }

  /**
   * Splits into parts proportional to integer ratios using the largest-remainder
   * method. The parts always sum exactly to this amount.
   */
  allocate(ratios: number[]): Money[] {
    if (ratios.length === 0 || ratios.some((r) => !Number.isSafeInteger(r) || r < 0)) {
      throw new TypeError('ratios must be non-negative integers');
    }
    const total = ratios.reduce((a, b) => a + BigInt(b), 0n);
    if (total === 0n) throw new TypeError('ratios must not all be zero');
    const shares = ratios.map((r) => (this.santim * BigInt(r)) / total);
    const remainders = ratios.map((r, i) => ({ i, rem: (this.santim * BigInt(r)) % total }));
    let leftover = this.santim - shares.reduce((a, b) => a + b, 0n);
    remainders.sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.i - b.i));
    for (const { i } of remainders) {
      if (leftover === 0n) break;
      shares[i] = shares[i]! + 1n;
      leftover -= 1n;
    }
    return shares.map((s) => new Money(s, this.currency));
  }

  isZero(): boolean {
    return this.santim === 0n;
  }

  isNegative(): boolean {
    return this.santim < 0n;
  }

  isPositive(): boolean {
    return this.santim > 0n;
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.santim === other.santim;
  }

  compare(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other);
    return this.santim < other.santim ? -1 : this.santim > other.santim ? 1 : 0;
  }

  /** "1500.00" */
  toDecimalString(): string {
    const neg = this.santim < 0n;
    const abs = neg ? -this.santim : this.santim;
    const whole = abs / 100n;
    const cents = (abs % 100n).toString().padStart(2, '0');
    return `${neg ? '-' : ''}${whole}.${cents}`;
  }

  toJSON(): { amount: string; currency: Currency } {
    return { amount: this.toDecimalString(), currency: this.currency };
  }

  private assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency) throw new TypeError('currency mismatch');
  }
}

function divRound(n: bigint, d: bigint, mode: RoundingMode): bigint {
  const q = n / d;
  const r = n % d;
  if (r === 0n) return q;
  const sign = n < 0n !== d < 0n ? -1n : 1n;
  const twiceR = (r < 0n ? -r : r) * 2n;
  const absD = d < 0n ? -d : d;
  switch (mode) {
    case 'DOWN':
      return q;
    case 'UP':
      return q + sign;
    case 'HALF_UP':
      return twiceR >= absD ? q + sign : q;
    case 'HALF_EVEN':
      if (twiceR > absD) return q + sign;
      if (twiceR < absD) return q;
      return q % 2n === 0n ? q : q + sign;
  }
}
