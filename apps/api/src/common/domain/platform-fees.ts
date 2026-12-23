import type { FeeCalculation } from '@prisma/client';

/**
 * One admin-set rate, copied from an ACTIVE fee schedule into an Ekub's rules when it is created,
 * so members agree to the exact rate and a later schedule change never applies to them silently.
 * Amounts are santim as decimal strings (JSON has no bigint).
 */
export interface FeeRate {
  scheduleId: string;
  code: string;
  version: number;
  calculation: FeeCalculation;
  basisPoints: number | null;
  fixedAmount: string | null;
  minAmount: string | null;
  maxAmount: string | null;
  disclosure: { en: string; am: string; om?: string };
}

/** The platform's charges on a company-managed Ekub. Organizer-managed Ekubs carry none. */
export interface PlatformFees {
  /** Taken from each round's payout, on the contributions (not on late fees). */
  payoutServiceFee: FeeRate | null;
  /** The platform's share of the late fees collected in the round. */
  lateFeeShare: FeeRate | null;
  /** Set aside from each round's contributions to cover a member who defaults after their payout. */
  guaranteeFund: FeeRate | null;
}

export const NO_PLATFORM_FEES: PlatformFees = {
  payoutServiceFee: null,
  lateFeeShare: null,
  guaranteeFund: null,
};

/** The fee on `base` santim, rounded down and clamped to the schedule's min/max. */
export function feeOn(rate: FeeRate | null | undefined, base: bigint): bigint {
  if (!rate || base <= 0n) return 0n;
  const fixed = rate.fixedAmount ? BigInt(rate.fixedAmount) : 0n;
  const bps = BigInt(rate.basisPoints ?? 0);
  let fee =
    rate.calculation === 'FIXED'
      ? fixed
      : rate.calculation === 'BASIS_POINTS'
        ? (base * bps) / 10_000n
        : fixed + (base * bps) / 10_000n;
  if (rate.minAmount) fee = fee < BigInt(rate.minAmount) ? BigInt(rate.minAmount) : fee;
  if (rate.maxAmount) fee = fee > BigInt(rate.maxAmount) ? BigInt(rate.maxAmount) : fee;
  return fee > base ? base : fee;
}

export interface PayoutBreakdown {
  contributions: bigint;
  lateFees: bigint;
  gross: bigint;
  serviceFee: bigint;
  /** Trusted-payer reward: part of the service fee the recipient does not pay. */
  serviceFeeDiscount: bigint;
  lateFeeShare: bigint;
  guaranteeFund: bigint;
  /** What the recipient receives. */
  net: bigint;
}

/**
 * Splits a company-managed round's pot: the recipient gets everything collected (contributions
 * and late fees) less the service fee (after any trusted-payer discount), the platform's late-fee
 * share and the guarantee fund share.
 */
export function companyPayout(input: {
  contributions: bigint;
  lateFees: bigint;
  fees: PlatformFees | null | undefined;
  serviceFeeDiscountBps?: number;
}): PayoutBreakdown {
  const fees = input.fees ?? NO_PLATFORM_FEES;
  const serviceFee = feeOn(fees.payoutServiceFee, input.contributions);
  const discountBps = BigInt(Math.max(0, Math.min(10_000, input.serviceFeeDiscountBps ?? 0)));
  const serviceFeeDiscount = (serviceFee * discountBps) / 10_000n;
  const lateFeeShare = feeOn(fees.lateFeeShare, input.lateFees);
  const guaranteeFund = feeOn(fees.guaranteeFund, input.contributions);
  const gross = input.contributions + input.lateFees;
  const net = gross - (serviceFee - serviceFeeDiscount) - lateFeeShare - guaranteeFund;
  if (net < 0n) throw new Error('platform fees exceed the pot');
  return {
    contributions: input.contributions,
    lateFees: input.lateFees,
    gross,
    serviceFee,
    serviceFeeDiscount,
    lateFeeShare,
    guaranteeFund,
    net,
  };
}

/** A rate as members read it: "2% of each payout (min 10 ETB)". Plain, no jargon. */
export function rateLabel(rate: FeeRate | null): string | null {
  if (!rate) return null;
  const etb = (s: string) =>
    `${(Number(BigInt(s)) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} ETB`;
  const pct = rate.basisPoints !== null ? `${rate.basisPoints / 100}%` : null;
  const parts =
    rate.calculation === 'FIXED'
      ? [etb(rate.fixedAmount ?? '0')]
      : rate.calculation === 'BASIS_POINTS'
        ? [pct!]
        : [`${etb(rate.fixedAmount ?? '0')} + ${pct}`];
  if (rate.minAmount) parts.push(`min ${etb(rate.minAmount)}`);
  if (rate.maxAmount) parts.push(`max ${etb(rate.maxAmount)}`);
  return parts.length > 1 ? `${parts[0]} (${parts.slice(1).join(', ')})` : parts[0]!;
}
