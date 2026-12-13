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
import { AppError, FieldError } from '../../../common/errors/app-error';
import { Money } from '../../../common/money/money';
import { canonicalJson, sha256Hex } from '../../../common/security/crypto';
import { ADDIS_ABABA_TZ } from '../../../common/time/clock';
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
}

/** API shape (decimal strings, nested deadline/lateFee/agreement); every field optional for merges. */
export interface RulesInput {
  contributionAmount?: string;
  frequency?: ContributionFrequency;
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
}

/** Changing any of these after activation alters what members owe or receive: unanimous consent. */
export const FINANCIAL_FIELDS = [
  'contributionAmount',
  'frequency',
  'shortfallPolicy',
  'lateFeeType',
  'lateFeeAmount',
  'lateFeeBasisPoints',
] as const;
/** Fixed at activation: positions, membership and history depend on them. */
export const FROZEN_AFTER_ACTIVATION = [
  'maxMembers',
  'numberOfRounds',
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
    contributionCollector: need(
      input.contributionCollector,
      base?.contributionCollector,
      'contributionCollector',
    ),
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
  return (Object.keys(a) as Array<keyof RulesSpec>).filter(
    (k) => canonicalJson(a[k]) !== canonicalJson(b[k]),
  );
}

export function rulesView(spec: RulesSpec, meta: { version: number; status: string; hash: string }) {
  return {
    version: meta.version,
    status: meta.status,
    contribution: Money.ofSantim(spec.contributionAmount).toJSON(),
    frequency: spec.frequency,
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
    agreement: { locale: spec.agreementLocale, text: spec.agreementText, hash: meta.hash },
  };
}

export function payoutPerRound(spec: RulesSpec): Money {
  return Money.ofSantim(spec.contributionAmount).multiply(spec.numberOfRounds);
}
