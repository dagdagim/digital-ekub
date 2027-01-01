import fc from 'fast-check';
import type { ContributionFrequency } from '@prisma/client';
import {
  addPeriods,
  computeSchedule,
  daysInMonth,
  maxDeadlineOffsetDays,
  parseDate,
  ScheduleRules,
  scheduleViolation,
  utcToZonedDate,
  zonedToUtc,
} from './schedule';

const TZ = 'Africa/Addis_Ababa';

const base: ScheduleRules = {
  startDate: '2027-01-05',
  frequency: 'WEEKLY',
  numberOfRounds: 12,
  deadlineOffsetDays: 2,
  deadlineLocalTime: '18:00',
  gracePeriodHours: 24,
  payoutOffsetDays: 1,
  timezone: TZ,
};

describe('several payments a round (weekly payments, the pot every 4 weeks)', () => {
  const four: ScheduleRules = { ...base, numberOfRounds: 10, paymentsPerRound: 4 };

  it('gives each round 4 weekly payments with their own deadline, and the pot after the last', () => {
    const rounds = computeSchedule(four);
    expect(rounds).toHaveLength(10);
    const [r1, r2] = rounds;
    expect(r1!.installments.map((p) => utcToZonedDate(p.startsAt, TZ))).toEqual([
      '2027-01-05',
      '2027-01-12',
      '2027-01-19',
      '2027-01-26',
    ]);
    // Each payment: deadline 2 days after it opens at 18:00, grace 24 h.
    expect(r1!.installments[1]!.deadline.toISOString()).toBe('2027-01-14T15:00:00.000Z');
    expect(r1!.installments[1]!.graceEndsAt.toISOString()).toBe('2027-01-15T15:00:00.000Z');
    // The round's own deadline and grace are the last payment's; the pot goes the day after.
    expect(r1!.contributionDeadline).toEqual(r1!.installments[3]!.deadline);
    expect(r1!.graceEndsAt).toEqual(r1!.installments[3]!.graceEndsAt);
    expect(r1!.scheduledPayoutAt.toISOString()).toBe('2027-01-30T06:00:00.000Z');
    // Round 2 opens 4 weeks after round 1.
    expect(utcToZonedDate(r2!.startsAt, TZ)).toBe('2027-02-02');
    // Ten payouts, one every 4 weeks: the last round opens 36 weeks in.
    expect(utcToZonedDate(rounds[9]!.startsAt, TZ)).toBe('2027-09-14');
    expect(scheduleViolation(rounds)).toBeNull();
  });

  it('one payment a round is the schedule it always was', () => {
    const one = computeSchedule({ ...base, paymentsPerRound: 1 });
    const none = computeSchedule(base);
    expect(one).toEqual(none);
    expect(none[0]!.installments).toHaveLength(1);
    expect(none[0]!.installments[0]!.deadline).toEqual(none[0]!.contributionDeadline);
  });

  it('a monthly Ekub paid 3 times a round moves 3 months a round and keeps the day of month', () => {
    const rounds = computeSchedule({
      ...base,
      frequency: 'MONTHLY',
      startDate: '2027-01-31',
      deadlineOffsetDays: 5,
      numberOfRounds: 3,
      paymentsPerRound: 3,
    });
    expect(rounds.map((r) => utcToZonedDate(r.startsAt, TZ))).toEqual(['2027-01-31', '2027-04-30', '2027-07-31']);
    expect(rounds[0]!.installments.map((p) => utcToZonedDate(p.startsAt, TZ))).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
    ]);
    expect(scheduleViolation(rounds)).toBeNull();
  });
});

describe('schedule (Africa/Addis_Ababa, UTC+3, no DST)', () => {
  it('places round 1 at local midnight and the deadline at local 18:00', () => {
    const [r1] = computeSchedule(base);
    expect(r1!.startsAt.toISOString()).toBe('2027-01-04T21:00:00.000Z');
    expect(r1!.contributionDeadline.toISOString()).toBe('2027-01-07T15:00:00.000Z');
    expect(r1!.graceEndsAt.toISOString()).toBe('2027-01-08T15:00:00.000Z');
    // Payout: grace day + 1 at 09:00 local.
    expect(r1!.scheduledPayoutAt.toISOString()).toBe('2027-01-09T06:00:00.000Z');
  });

  it('generates exactly numberOfRounds rounds, weekly apart', () => {
    const rounds = computeSchedule(base);
    expect(rounds).toHaveLength(12);
    expect(rounds.map((r) => r.roundNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(rounds[1]!.roundStartDate).toBe('2027-01-12');
    expect(scheduleViolation(rounds)).toBeNull();
  });

  it('clamps monthly rounds to the month end and returns to the anchor day', () => {
    expect(addPeriods('2027-01-31', 'MONTHLY', 1)).toBe('2027-02-28');
    expect(addPeriods('2027-01-31', 'MONTHLY', 2)).toBe('2027-03-31');
    expect(addPeriods('2028-01-31', 'MONTHLY', 1)).toBe('2028-02-29');
    expect(addPeriods('2027-11-30', 'MONTHLY', 3)).toBe('2028-02-29');
    const monthly = computeSchedule({
      ...base,
      frequency: 'MONTHLY',
      startDate: '2027-01-31',
      numberOfRounds: 4,
    });
    expect(monthly.map((r) => r.roundStartDate)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
  });

  it('recomputes from an anchor (rule changes keep the next round start)', () => {
    const rounds = computeSchedule({ ...base, frequency: 'BIWEEKLY' }, 5, {
      roundNumber: 5,
      date: '2027-02-02',
    });
    expect(rounds[0]!.roundNumber).toBe(5);
    expect(rounds[0]!.roundStartDate).toBe('2027-02-02');
    expect(rounds[1]!.roundStartDate).toBe('2027-02-16');
    expect(rounds).toHaveLength(8);
  });

  it('detects a payout that lands after the next deadline', () => {
    const daily = computeSchedule({
      ...base,
      frequency: 'DAILY',
      deadlineOffsetDays: 0,
      gracePeriodHours: 24,
    });
    expect(scheduleViolation(daily)).toEqual({ round: 1, code: 'PAYOUT_AFTER_NEXT_DEADLINE' });
  });

  it('property: local wall time round-trips through UTC in Addis Ababa', () => {
    fc.assert(
      fc.property(
        fc.date({
          min: new Date('2026-01-01T00:00:00Z'),
          max: new Date('2040-12-31T00:00:00Z'),
          noInvalidDate: true,
        }),
        fc.integer({ min: 0, max: 23 }),
        fc.integer({ min: 0, max: 59 }),
        (d, h, m) => {
          const date = d.toISOString().slice(0, 10);
          const time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
          const utc = zonedToUtc(date, time, TZ);
          expect(utc.getTime() - Date.parse(`${date}T${time}:00Z`)).toBe(-3 * 3600 * 1000);
          expect(utcToZonedDate(utc, TZ)).toBe(date);
        },
      ),
    );
  });

  it('property: monthly periods never overflow the month and keep the anchor day when possible', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2026, max: 2040 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 0, max: 60 }),
        (y, m, d, n) => {
          const day = Math.min(d, daysInMonth(y, m));
          const anchor = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const out = parseDate(addPeriods(anchor, 'MONTHLY', n));
          expect(out.d).toBe(Math.min(day, daysInMonth(out.y, out.m)));
          expect((out.y - y) * 12 + (out.m - m)).toBe(n);
        },
      ),
    );
  });

  it('property: valid rules always give strictly ordered rounds with no violation', () => {
    const freq = fc.constantFrom<ContributionFrequency>('WEEKLY', 'BIWEEKLY', 'MONTHLY');
    fc.assert(
      fc.property(
        freq,
        fc.integer({ min: 2, max: 40 }),
        fc.date({
          min: new Date('2026-06-01T00:00:00Z'),
          max: new Date('2035-01-01T00:00:00Z'),
          noInvalidDate: true,
        }),
        fc.integer({ min: 0, max: 23 }),
        fc.integer({ min: 0, max: 48 }),
        fc.integer({ min: 1, max: 2 }),
        (frequency, n, start, hour, grace, payoutOffset) => {
          const rules: ScheduleRules = {
            startDate: start.toISOString().slice(0, 10),
            frequency,
            numberOfRounds: n,
            // Leave room for grace + payout before the next round's deadline.
            deadlineOffsetDays: Math.min(2, maxDeadlineOffsetDays(frequency)),
            deadlineLocalTime: `${String(hour).padStart(2, '0')}:00`,
            gracePeriodHours: grace,
            payoutOffsetDays: payoutOffset,
            timezone: TZ,
          };
          const rounds = computeSchedule(rules);
          expect(rounds).toHaveLength(n);
          expect(scheduleViolation(rounds)).toBeNull();
          for (const r of rounds) {
            expect(r.startsAt.getTime()).toBeLessThan(r.contributionDeadline.getTime());
            expect(r.contributionDeadline.getTime()).toBeLessThanOrEqual(r.graceEndsAt.getTime());
            expect(r.graceEndsAt.getTime()).toBeLessThan(r.scheduledPayoutAt.getTime());
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
