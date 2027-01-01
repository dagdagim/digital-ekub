import { Money } from '../../../common/money/money';
import { paymentsPerRoundOf, type RulesSpec } from './rules';
import type { ScheduleRules } from './schedule';

export function scheduleRulesOf(spec: RulesSpec): ScheduleRules {
  return {
    startDate: spec.startDate,
    frequency: spec.frequency,
    numberOfRounds: spec.numberOfRounds,
    deadlineOffsetDays: spec.deadlineOffsetDays,
    deadlineLocalTime: spec.deadlineLocalTime,
    gracePeriodHours: spec.gracePeriodHours,
    payoutOffsetDays: spec.payoutOffsetDays,
    timezone: spec.timezone,
    paymentsPerRound: paymentsPerRoundOf(spec),
  };
}

/** Pool a round collects when every member pays every payment: amount × members × payments. */
export function expectedPool(spec: RulesSpec): bigint {
  return Money.ofSantim(spec.contributionAmount).multiply(spec.maxMembers * paymentsPerRoundOf(spec)).santim;
}

/** Late fee charged once when an obligation becomes OVERDUE. Rounded down: never over-charge. */
export function lateFeeFor(
  spec: Pick<RulesSpec, 'lateFeeType' | 'lateFeeAmount' | 'lateFeeBasisPoints'>,
  amountDue: bigint,
): bigint {
  switch (spec.lateFeeType) {
    case 'FIXED':
      return spec.lateFeeAmount ?? 0n;
    case 'BASIS_POINTS':
      return Money.ofSantim(amountDue).percentBps(spec.lateFeeBasisPoints ?? 0, 'DOWN').santim;
    default:
      return 0n;
  }
}
