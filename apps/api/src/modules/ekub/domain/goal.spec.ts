import { Money } from '../../../common/money/money';
import { effectiveGoal, goalColumns, goalProgress, goalView } from './goal';

describe('goal Ekub', () => {
  it('parses a goal, trims the name, and clears it with null', () => {
    expect(goalColumns({ name: '  School fees ', amount: '12000.00' })).toEqual({
      goalName: 'School fees',
      goalAmount: 1_200_000n,
    });
    expect(goalColumns(null)).toEqual({ goalName: null, goalAmount: null });
  });

  it('refuses a zero or absurd target', () => {
    expect(() => goalColumns({ name: 'Nothing', amount: '0.00' })).toThrow();
    expect(() => goalColumns({ name: 'Too much', amount: '10000000.01' })).toThrow();
  });

  it('says whether one payout reaches the goal', () => {
    const g = { goalName: 'Bajaj', goalAmount: 30_000_00n };
    expect(goalView(g, Money.parse('30000.00'))?.payoutCoversGoal).toBe(true);
    expect(goalView(g, Money.parse('29999.99'))?.payoutCoversGoal).toBe(false);
    expect(goalView({ goalName: null, goalAmount: null }, Money.parse('1.00'))).toBeNull();
  });

  it("measures progress against the member's own goal before the group's", () => {
    const group = { goalName: 'Wedding', goalAmount: 50_000_00n };
    expect(effectiveGoal({ goalName: null, goalAmount: null }, group)).toEqual({
      name: 'Wedding',
      amount: 50_000_00n,
      source: 'GROUP',
    });
    expect(effectiveGoal({ goalName: 'A sheep for the holiday', goalAmount: 9_000_00n }, group)?.source).toBe(
      'MINE',
    );
    expect(
      effectiveGoal({ goalName: null, goalAmount: null }, { goalName: null, goalAmount: null }),
    ).toBeNull();
  });

  it('reports saved, left and a percentage that only shows 100 when reached', () => {
    const goal = { name: 'School fees', amount: 1_000_00n, source: 'MINE' as const };
    expect(goalProgress(goal, 0n)).toEqual({
      name: 'School fees',
      source: 'MINE',
      target: { amount: '1000.00', currency: 'ETB' },
      saved: { amount: '0.00', currency: 'ETB' },
      left: { amount: '1000.00', currency: 'ETB' },
      percent: 0,
      reached: false,
    });
    expect(goalProgress(goal, 999_99n).percent).toBe(99);
    expect(goalProgress(goal, 1_200_00n)).toMatchObject({
      left: { amount: '0.00' },
      percent: 100,
      reached: true,
    });
  });
});
