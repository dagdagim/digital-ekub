import { AppError } from '../../../common/errors/app-error';
import { Money } from '../../../common/money/money';

/** A goal above this is a typing mistake, not a savings target. */
export const GOAL_MAX = Money.parse('10000000.00');

export interface GoalColumns {
  goalName: string | null;
  goalAmount: bigint | null;
}

/** Validates a goal from the API; null clears it. Name and amount are always set together. */
export function goalColumns(input: { name: string; amount: string } | null): GoalColumns {
  if (input === null) return { goalName: null, goalAmount: null };
  const amount = Money.parse(input.amount, 'ETB', 'goal.amount');
  if (!amount.isPositive() || amount.compare(GOAL_MAX) > 0) {
    throw new AppError('VALIDATION_FAILED', 'The goal must be between 0.01 and 10,000,000.00 ETB', {}, [
      { field: 'goal.amount', code: 'OUT_OF_RANGE' },
    ]);
  }
  return { goalName: input.name.trim(), goalAmount: amount.santim };
}

/** What a goal Ekub saves for, and whether one payout reaches it. */
export function goalView(g: GoalColumns, payout: Money) {
  if (!g.goalName || g.goalAmount === null) return null;
  const target = Money.ofSantim(g.goalAmount);
  return { name: g.goalName, amount: target.toJSON(), payoutCoversGoal: payout.compare(target) >= 0 };
}

/** The goal a member's progress is measured against: their own if set, else the group's. */
export function effectiveGoal(
  member: GoalColumns,
  group: GoalColumns,
): { name: string; amount: bigint; source: 'MINE' | 'GROUP' } | null {
  if (member.goalName && member.goalAmount !== null) {
    return { name: member.goalName, amount: member.goalAmount, source: 'MINE' };
  }
  if (group.goalName && group.goalAmount !== null) {
    return { name: group.goalName, amount: group.goalAmount, source: 'GROUP' };
  }
  return null;
}

/** A member's progress: settled contributions against the target. */
export function goalProgress(
  goal: { name: string; amount: bigint; source: 'MINE' | 'GROUP' },
  savedSantim: bigint,
) {
  const target = goal.amount;
  const left = target > savedSantim ? target - savedSantim : 0n;
  // Whole percent, rounded down so 100 only shows once the goal is truly reached.
  const percent = Number(savedSantim >= target ? 100n : (savedSantim * 100n) / target);
  return {
    name: goal.name,
    source: goal.source,
    target: Money.ofSantim(target).toJSON(),
    saved: Money.ofSantim(savedSantim).toJSON(),
    left: Money.ofSantim(left).toJSON(),
    percent,
    reached: savedSantim >= target,
  };
}
