import { Prisma } from '@prisma/client';
import type {
  ContributionCollector,
  ContributionFrequency,
  EkubRuleVersion,
  KycLevel,
  LateFeeType,
  Locale,
  OperatingMode,
  PayoutAllocationMethod,
  ShortfallPolicy,
} from '@prisma/client';
import type { PayTo } from '../../../common/domain/pay-to';
import { companyPayout, PlatformFees, rateLabel } from '../../../common/domain/platform-fees';
import { AppError, FieldError } from '../../../common/errors/app-error';
import { Money } from '../../../common/money/money';
import { canonicalJson, sha256Hex } from '../../../common/security/crypto';
import { ADDIS_ABABA_TZ } from '../../../common/time/clock';
import { agreementTranslations } from './standard-agreement';
import { computeSchedule, isValidDate, maxDeadlineOffsetDays, scheduleViolation } from './schedule';

export interface MembershipRequirements {
  minAge?: number;
  notes?: string;
}
export interface CancellationPolicy {
  notes?: string;
}
/** v1: leaving after activation is not possible (substitution disabled, docs/17 D-17). */
export interface ExitPolicy {
  exitAfterActivation: 'NOT_ALLOWED';
  notes?: string;
}

/** The full, canonical rules of one version. Money in santim. */
export interface RulesSpec {
  currency: 'ETB';
  contributionAmount: bigint;
  frequency: ContributionFrequency;
  timezone: string;
  maxMembers: number;
  numberOfRounds: number;
  startDate: string;
  deadlineOffsetDays: number;
  deadlineLocalTime: string;
  gracePeriodHours: number;
  defaultAfterDays: number;
  payoutOffsetDays: number;
  payoutAllocationMethod: PayoutAllocationMethod;
  contributionCollector: ContributionCollector;
  shortfallPolicy: ShortfallPolicy;
  lateFeeType: LateFeeType;
  lateFeeAmount: bigint | null;
  lateFeeBasisPoints: number | null;
  requiresJoinApproval: boolean;
  minKycLevel: KycLevel;
  membershipRequirements: MembershipRequirements;
  cancellationPolicy: CancellationPolicy;
  exitPolicy: ExitPolicy;
  agreementText: string;
  agreementLocale: Locale;
  /** ORGANIZER collector only: the account members transfer to. Absent (not null) when unset. */
  payTo?: PayTo;
  /** COMPANY collector only: the platform's rates, copied from the active fee schedules. */
  platformFees?: PlatformFees;
  /**
   * Payments each member makes before the round's pot goes out (2..12). Absent (not 1) when
   * members pay once a round, so agreements signed before this existed keep their hash.
   */
  paymentsPerRound?: number;
}

/** Payments each member makes in one round: 1 unless the Ekub collects several times a round. */
export function paymentsPerRoundOf(spec: Pick<RulesSpec, 'paymentsPerRound'>): number {
  return spec.paymentsPerRound ?? 1;
}

/** API shape (decimal strings, nested deadline/lateFee/agreement); every field optional for merges. */
export interface RulesInput {
  contributionAmount?: string;
  frequency?: ContributionFrequency;
  /** How many payments make one round (the pot goes out after the last); default 1. */
  paymentsPerRound?: number;
  maxMembers?: number;
  startDate?: string;
  deadline?: { offsetDays?: number; localTime?: string };
  gracePeriodHours?: number;
  defaultAfterDays?: number;
  payoutOffsetDays?: number;
  payoutAllocationMethod?: PayoutAllocationMethod;
  contributionCollector?: ContributionCollector;
  shortfallPolicy?: ShortfallPolicy;
  lateFee?: { type: LateFeeType; amount?: string; basisPoints?: number };
  minKycLevel?: KycLevel;
  requiresJoinApproval?: boolean;
  membershipRequirements?: MembershipRequirements;
  cancellationPolicy?: CancellationPolicy;
  exitPolicy?: ExitPolicy;
  agreement?: { locale?: Locale; text?: string };
  /** Resolved by the service from the organizer's own payout account; null removes it. */
  payTo?: PayTo | null;
}

/** Rules as the API takes them: the receiving account is named by the organizer's payout account. */
export type RulesApiInput = Omit<RulesInput, 'payTo'> & { payTo?: { payoutAccountId: string } | null };

/** Changing any of these after activation alters what members owe or receive: unanimous consent. */
export const FINANCIAL_FIELDS = [
  'contributionAmount',
  'frequency',
  'shortfallPolicy',
  'lateFeeType',
  'lateFeeAmount',
  'lateFeeBasisPoints',
  'payTo', // where the money goes
  'platformFees', // what the platform takes
] as const;
/** Fixed at activation: positions, membership and history depend on them. */
export const FROZEN_AFTER_ACTIVATION = [
  'maxMembers',
  'numberOfRounds',
  'paymentsPerRound',
  'startDate',
  'payoutAllocationMethod',
  'contributionCollector',
  'minKycLevel',
  'requiresJoinApproval',
  'timezone',
  'currency',
] as const;

export function rulesFromRow(row: EkubRuleVersion): RulesSpec {
  return {
    currency: 'ETB',
    contributionAmount: row.contributionAmount,
    frequency: row.frequency,
    timezone: row.timezone,
    maxMembers: row.maxMembers,
    numberOfRounds: row.numberOfRounds,
    startDate: row.startDate.toISOString().slice(0, 10),
    deadlineOffsetDays: row.deadlineOffsetDays,
    deadlineLocalTime: row.deadlineLocalTime.toISOString().slice(11, 16),
    gracePeriodHours: row.gracePeriodHours,
    defaultAfterDays: row.defaultAfterDays,
    payoutOffsetDays: row.payoutOffsetDays,
    payoutAllocationMethod: row.payoutAllocationMethod,
    contributionCollector: row.contributionCollector,
    shortfallPolicy: row.shortfallPolicy,
    lateFeeType: row.lateFeeType,
    lateFeeAmount: row.lateFeeAmount,
    lateFeeBasisPoints: row.lateFeeBasisPoints,
    requiresJoinApproval: row.requiresJoinApproval,
    minKycLevel: row.minKycLevel,
    membershipRequirements: row.membershipRequirements as MembershipRequirements,
    cancellationPolicy: row.cancellationPolicy as CancellationPolicy,
    exitPolicy: row.exitPolicy as unknown as ExitPolicy,
    agreementText: row.agreementText,
    agreementLocale: row.agreementLocale,
    ...(row.payTo ? { payTo: row.payTo as unknown as PayTo } : {}),
    ...(row.platformFees ? { platformFees: row.platformFees as unknown as PlatformFees } : {}),
    ...(row.paymentsPerRound > 1 ? { paymentsPerRound: row.paymentsPerRound } : {}),
  };
}

/** Column values for an `ekub_rules` row (without ids, version, status). */
export function rulesToColumns(spec: RulesSpec) {
  return {
    currency: spec.currency,
    contributionAmount: spec.contributionAmount,
    frequency: spec.frequency,
    scheduleCalendar: 'GREGORIAN' as const,
    timezone: spec.timezone,
    maxMembers: spec.maxMembers,
    numberOfRounds: spec.numberOfRounds,
    paymentsPerRound: paymentsPerRoundOf(spec),
    startDate: new Date(`${spec.startDate}T00:00:00Z`),
    deadlineOffsetDays: spec.deadlineOffsetDays,
    deadlineLocalTime: new Date(`1970-01-01T${spec.deadlineLocalTime}:00Z`),
    gracePeriodHours: spec.gracePeriodHours,
    defaultAfterDays: spec.defaultAfterDays,
    payoutOffsetDays: spec.payoutOffsetDays,
    payoutAllocationMethod: spec.payoutAllocationMethod,
    contributionCollector: spec.contributionCollector,
    shortfallPolicy: spec.shortfallPolicy,
    lateFeeType: spec.lateFeeType,
    lateFeeAmount: spec.lateFeeAmount,
    lateFeeBasisPoints: spec.lateFeeBasisPoints,
    requiresJoinApproval: spec.requiresJoinApproval,
    minKycLevel: spec.minKycLevel,
    membershipRequirements: spec.membershipRequirements as object,
    cancellationPolicy: spec.cancellationPolicy as object,
    exitPolicy: spec.exitPolicy as object,
    agreementText: spec.agreementText,
    agreementLocale: spec.agreementLocale,
    payTo: spec.payTo ? (spec.payTo as unknown as Prisma.InputJsonObject) : Prisma.DbNull,
    platformFees: spec.platformFees
      ? (spec.platformFees as unknown as Prisma.InputJsonObject)
      : Prisma.DbNull,
  };
}

/**
 * Merges API input over a base version. On create (`base` null) every field is required;
 * the DTO guarantees presence, this re-checks to keep the domain safe on its own.
 */
export function mergeRules(base: RulesSpec | null, input: RulesInput): RulesSpec {
  const need = <T>(v: T | undefined, b: T | undefined, field: string): T => {
    if (v !== undefined) return v;
    if (b !== undefined) return b;
    throw new AppError('VALIDATION_FAILED', undefined, {}, [{ field: `rules.${field}`, code: 'REQUIRED' }]);
  };
  const amount =
    input.contributionAmount !== undefined
      ? Money.parse(input.contributionAmount, 'ETB', 'rules.contributionAmount').santim
      : need<bigint>(undefined, base?.contributionAmount, 'contributionAmount');
  const maxMembers = need(input.maxMembers, base?.maxMembers, 'maxMembers');
  let lateFeeType = base?.lateFeeType ?? 'NONE';
  let lateFeeAmount = base?.lateFeeAmount ?? null;
  let lateFeeBasisPoints = base?.lateFeeBasisPoints ?? null;
  if (input.lateFee) {
    lateFeeType = input.lateFee.type;
    lateFeeAmount =
      input.lateFee.type === 'FIXED' && input.lateFee.amount !== undefined
        ? Money.parse(input.lateFee.amount, 'ETB', 'rules.lateFee.amount').santim
        : null;
    lateFeeBasisPoints = input.lateFee.type === 'BASIS_POINTS' ? (input.lateFee.basisPoints ?? null) : null;
  }
  const collector = need(input.contributionCollector, base?.contributionCollector, 'contributionCollector');
  const paymentsPerRound = input.paymentsPerRound ?? base?.paymentsPerRound ?? 1;
  // Only an organizer who collects has a receiving account; switching away drops it.
  const payTo =
    collector !== 'ORGANIZER' || input.payTo === null
      ? undefined
      : input.payTo !== undefined
        ? input.payTo
        : base?.payTo;
  return {
    currency: 'ETB',
    contributionAmount: amount,
    frequency: need(input.frequency, base?.frequency, 'frequency'),
    timezone: base?.timezone ?? ADDIS_ABABA_TZ,
    maxMembers,
    numberOfRounds: maxMembers, // v1: one position per member (D-18)
    startDate: need(input.startDate, base?.startDate, 'startDate'),
    deadlineOffsetDays: need(input.deadline?.offsetDays, base?.deadlineOffsetDays, 'deadline.offsetDays'),
    deadlineLocalTime: need(input.deadline?.localTime, base?.deadlineLocalTime, 'deadline.localTime'),
    gracePeriodHours: need(input.gracePeriodHours, base?.gracePeriodHours, 'gracePeriodHours'),
    defaultAfterDays: need(input.defaultAfterDays, base?.defaultAfterDays, 'defaultAfterDays'),
    payoutOffsetDays: need(input.payoutOffsetDays, base?.payoutOffsetDays, 'payoutOffsetDays'),
    payoutAllocationMethod: need(
      input.payoutAllocationMethod,
      base?.payoutAllocationMethod,
      'payoutAllocationMethod',
    ),
    contributionCollector: collector,
    shortfallPolicy: need(input.shortfallPolicy, base?.shortfallPolicy, 'shortfallPolicy'),
    lateFeeType,
    lateFeeAmount,
    lateFeeBasisPoints,
    requiresJoinApproval: need(
      input.requiresJoinApproval,
      base?.requiresJoinApproval,
      'requiresJoinApproval',
    ),
    minKycLevel: need(input.minKycLevel, base?.minKycLevel, 'minKycLevel'),
    membershipRequirements: need(
      input.membershipRequirements,
      base?.membershipRequirements,
      'membershipRequirements',
    ),
    cancellationPolicy: need(input.cancellationPolicy, base?.cancellationPolicy, 'cancellationPolicy'),
    exitPolicy: need(input.exitPolicy, base?.exitPolicy, 'exitPolicy'),
    agreementText: need(input.agreement?.text, base?.agreementText, 'agreement.text'),
    agreementLocale: need(input.agreement?.locale, base?.agreementLocale, 'agreement.locale'),
    ...(payTo ? { payTo } : {}),
    // Set by the service from the active fee schedules; kept only while the company collects.
    ...(collector === 'COMPANY' && base?.platformFees ? { platformFees: base.platformFees } : {}),
    ...(paymentsPerRound !== 1 ? { paymentsPerRound } : {}),
  };
}

export interface RulesContext {
  /** Today in Africa/Addis_Ababa. */
  today: string;
  minAmount: bigint;
  maxAmount: bigint;
  maxMembersLimit: number;
  maxLateFeeBps: number;
  operatingMode: OperatingMode;
  /** Pre-activation the first round must start tomorrow or later. */
  requireFutureStart: boolean;
  /** At least one company receiving account is active (COMPANY collector). */
  companyAccountActive?: boolean;
  /**
   * The organizer's plan: biggest pot a round (contribution × members, santim) for Ekubs whose
   * members pay the organizer or each winner. Unset or null: no limit.
   */
  maxPotPerRound?: bigint | null;
}

/** Contribution × members × payments a round: what one round's winner receives before any fees. */
export function potPerRound(
  spec: Pick<RulesSpec, 'contributionAmount' | 'maxMembers' | 'paymentsPerRound'>,
): bigint {
  return (
    spec.contributionAmount *
    BigInt(Math.max(0, Math.trunc(spec.maxMembers))) *
    BigInt(paymentsPerRoundOf(spec))
  );
}

/** Throws VALIDATION_FAILED (field errors) or SCHEDULE_INVALID. */
export function validateRules(spec: RulesSpec, ctx: RulesContext): void {
  const errors: FieldError[] = [];
  const err = (field: string, code: string) => errors.push({ field: `rules.${field}`, code });

  if (spec.contributionAmount < ctx.minAmount || spec.contributionAmount > ctx.maxAmount) {
    err('contributionAmount', 'OUT_OF_RANGE');
  }
  if (
    !Number.isInteger(spec.maxMembers) ||
    spec.maxMembers < 2 ||
    spec.maxMembers > Math.min(500, ctx.maxMembersLimit)
  ) {
    err('maxMembers', spec.maxMembers > 1 && spec.maxMembers <= 500 ? 'PLAN_LIMIT' : 'OUT_OF_RANGE');
  }
  const planned =
    spec.contributionCollector === 'ORGANIZER' || spec.contributionCollector === 'RECIPIENT_DIRECT';
  if (planned && ctx.maxPotPerRound != null && potPerRound(spec) > ctx.maxPotPerRound) {
    const birr = (v: bigint) => Money.ofSantim(v).toDecimalString();
    errors.push({
      field: 'rules.contributionAmount',
      code: 'POT_OVER_PLAN',
      message:
        `A round's pot would be ${birr(potPerRound(spec))} birr (contribution × members × payments a round). ` +
        `Your plan allows up to ${birr(ctx.maxPotPerRound)}. Choose a bigger plan, or lower the amount or the members.`,
    });
  }
  const k = spec.paymentsPerRound;
  if (k !== undefined && (!Number.isInteger(k) || k < 2 || k > 12)) err('paymentsPerRound', 'OUT_OF_RANGE');
  if (!isValidDate(spec.startDate)) err('startDate', 'INVALID');
  else if (ctx.requireFutureStart && spec.startDate <= ctx.today) err('startDate', 'MUST_BE_FUTURE');
  if (spec.deadlineOffsetDays < 0 || spec.deadlineOffsetDays > maxDeadlineOffsetDays(spec.frequency)) {
    err('deadline.offsetDays', 'OUT_OF_RANGE');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(spec.deadlineLocalTime)) err('deadline.localTime', 'INVALID');
  if (spec.gracePeriodHours < 0 || spec.gracePeriodHours > 168) err('gracePeriodHours', 'OUT_OF_RANGE');
  if (spec.defaultAfterDays < 1 || spec.defaultAfterDays > 90) err('defaultAfterDays', 'OUT_OF_RANGE');
  if (spec.payoutOffsetDays < 0 || spec.payoutOffsetDays > 30) err('payoutOffsetDays', 'OUT_OF_RANGE');

  const custodial = ctx.operatingMode !== 'TRACKING';
  if (custodial !== (spec.contributionCollector === 'PLATFORM'))
    err('contributionCollector', 'MODE_MISMATCH');
  // Before activation the money's destination must be settled; older active groups keep theirs.
  if (ctx.requireFutureStart) {
    if (spec.contributionCollector === 'ORGANIZER' && !spec.payTo) err('payTo', 'REQUIRED');
    if (spec.contributionCollector === 'COMPANY' && ctx.companyAccountActive === false)
      err('contributionCollector', 'COMPANY_ACCOUNT_NOT_SET');
  }

  const maxFee = Money.ofSantim(spec.contributionAmount).percentBps(ctx.maxLateFeeBps, 'DOWN').santim;
  if (spec.lateFeeType === 'FIXED') {
    if (spec.lateFeeAmount === null || spec.lateFeeAmount <= 0n) err('lateFee.amount', 'REQUIRED');
    else if (spec.lateFeeAmount > maxFee) err('lateFee.amount', 'TOO_HIGH');
  } else if (spec.lateFeeType === 'BASIS_POINTS') {
    if (spec.lateFeeBasisPoints === null || spec.lateFeeBasisPoints <= 0)
      err('lateFee.basisPoints', 'REQUIRED');
    else if (spec.lateFeeBasisPoints > ctx.maxLateFeeBps) err('lateFee.basisPoints', 'TOO_HIGH');
  }
  if (spec.minKycLevel === 'L0_PHONE') err('minKycLevel', 'TOO_LOW'); // DOB/age is verified at L1 (D-14)
  if (spec.exitPolicy?.exitAfterActivation !== 'NOT_ALLOWED')
    err('exitPolicy.exitAfterActivation', 'NOT_SUPPORTED');
  const text = spec.agreementText.trim();
  if (text.length < 50 || text.length > 20_000) err('agreement.text', 'LENGTH');
  if (errors.length) throw new AppError('VALIDATION_FAILED', 'Rules are invalid', {}, errors);

  const violation = scheduleViolation(computeSchedule(spec));
  if (violation)
    throw new AppError('SCHEDULE_INVALID', undefined, { round: violation.round, reason: violation.code });
}

/** SHA-256 over the canonical rules and agreement text, bound to the group and version. */
export function agreementHash(groupId: string, version: number, spec: RulesSpec): string {
  return sha256Hex(canonicalJson({ groupId, version, rules: spec }));
}

export function changedRuleFields(a: RulesSpec, b: RulesSpec): string[] {
  // Optional fields (payTo) may be set on one side only.
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])] as Array<keyof RulesSpec>;
  return keys.filter((k) => canonicalJson(a[k] ?? null) !== canonicalJson(b[k] ?? null));
}

export function rulesView(spec: RulesSpec, meta: { version: number; status: string; hash: string }) {
  return {
    version: meta.version,
    status: meta.status,
    contribution: Money.ofSantim(spec.contributionAmount).toJSON(),
    frequency: spec.frequency,
    paymentsPerRound: paymentsPerRoundOf(spec),
    maxMembers: spec.maxMembers,
    numberOfRounds: spec.numberOfRounds,
    startDate: spec.startDate,
    timezone: spec.timezone,
    deadline: { offsetDays: spec.deadlineOffsetDays, localTime: spec.deadlineLocalTime },
    gracePeriodHours: spec.gracePeriodHours,
    defaultAfterDays: spec.defaultAfterDays,
    payoutOffsetDays: spec.payoutOffsetDays,
    payoutAllocationMethod: spec.payoutAllocationMethod,
    contributionCollector: spec.contributionCollector,
    shortfallPolicy: spec.shortfallPolicy,
    lateFee: {
      type: spec.lateFeeType,
      amount: spec.lateFeeAmount !== null ? Money.ofSantim(spec.lateFeeAmount).toJSON() : null,
      basisPoints: spec.lateFeeBasisPoints,
    },
    minKycLevel: spec.minKycLevel,
    requiresJoinApproval: spec.requiresJoinApproval,
    membershipRequirements: spec.membershipRequirements,
    cancellationPolicy: spec.cancellationPolicy,
    exitPolicy: spec.exitPolicy,
    agreement: {
      locale: spec.agreementLocale,
      text: spec.agreementText,
      hash: meta.hash,
      // The standard text in every language, so members read it in theirs; null when the
      // organiser wrote their own.
      translations: agreementTranslations(spec),
    },
    // Always masked here: the full number is given only to members who owe a payment.
    payTo: spec.payTo
      ? {
          providerCode: spec.payTo.providerCode,
          accountMasked: spec.payTo.accountMasked,
          accountName: spec.payTo.accountName,
        }
      : null,
    platformFees: platformFeesView(spec),
  };
}

/** What members see before joining a company-managed Ekub: each charge and a worked example. */
export function platformFeesView(spec: RulesSpec) {
  if (spec.contributionCollector !== 'COMPANY') return null;
  const f = spec.platformFees;
  const pot = potPerRound(spec);
  const example = companyPayout({ contributions: pot, lateFees: 0n, fees: f });
  const item = (rate: PlatformFees[keyof PlatformFees] | undefined, amount: bigint) =>
    rate
      ? {
          label: rateLabel(rate)!,
          disclosure: rate.disclosure,
          exampleAmount: Money.ofSantim(amount).toJSON(),
        }
      : null;
  return {
    payoutServiceFee: item(f?.payoutServiceFee, example.serviceFee),
    guaranteeFund: item(f?.guaranteeFund, example.guaranteeFund),
    lateFeeShare: f?.lateFeeShare
      ? { label: rateLabel(f.lateFeeShare)!, disclosure: f.lateFeeShare.disclosure, exampleAmount: null }
      : null,
    example: {
      pot: Money.ofSantim(example.gross).toJSON(),
      youReceive: Money.ofSantim(example.net).toJSON(),
    },
  };
}

export function payoutPerRound(spec: RulesSpec): Money {
  return Money.ofSantim(spec.contributionAmount).multiply(spec.numberOfRounds * paymentsPerRoundOf(spec));
}
