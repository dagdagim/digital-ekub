import { daysLate, dueReminder, isDueTodayMorning, REMINDER_OFFSETS } from './reminder-planner';
import { TEMPLATES } from '../domain/catalog';

const due = new Date('2026-12-20T15:00:00Z');
const before = (h: number) => new Date(due.getTime() - h * 3600_000);

describe('dueReminder', () => {
  it('is null more than 48 h before and after the deadline', () => {
    expect(dueReminder(due, before(49))).toBeNull();
    expect(dueReminder(due, due)).toBeNull();
    expect(dueReminder(due, before(-1))).toBeNull();
  });

  it('picks the latest offset that has passed', () => {
    expect(dueReminder(due, before(48))?.hours).toBe(48);
    expect(dueReminder(due, before(30))?.hours).toBe(48);
    expect(dueReminder(due, before(24))?.hours).toBe(24);
    expect(dueReminder(due, before(3))?.hours).toBe(24);
    expect(dueReminder(due, before(1))?.hours).toBe(2);
  });

  it('sends only the latest reminder after an outage, never a burst', () => {
    expect(dueReminder(due, before(0.5))?.template).toBe('CONTRIBUTION_REMINDER_2H');
  });
});

describe('payment reminders reach members without internet', () => {
  it('the day-before reminder and every overdue notice also go by SMS', () => {
    const dayBefore = REMINDER_OFFSETS.find((o) => o.hours === 24)!;
    expect(TEMPLATES[dayBefore.template].channels).toContain('SMS');
    expect(TEMPLATES.OBLIGATION_OVERDUE.channels).toContain('SMS');
    expect(TEMPLATES.OBLIGATION_STILL_OVERDUE.channels).toContain('SMS');
  });

  it('counts whole days late, so the daily reminder goes out once a day', () => {
    expect(daysLate(due, new Date(due.getTime() + 3600_000))).toBe(0);
    expect(daysLate(due, new Date(due.getTime() + 24 * 3600_000))).toBe(1);
    expect(daysLate(due, new Date(due.getTime() + 47 * 3600_000))).toBe(1);
    expect(daysLate(due, new Date(due.getTime() + 72 * 3600_000))).toBe(3);
  });
});

describe('payment day reminder (Addis Ababa time)', () => {
  // Deadline 18:00 Addis = 15:00 UTC on 20 December.
  const at = (utc: string) => new Date(utc);
  it('goes out on the morning of the payment day, from 07:00 Addis', () => {
    expect(isDueTodayMorning(due, at('2026-12-20T03:59:00Z'))).toBe(false); // 06:59 Addis
    expect(isDueTodayMorning(due, at('2026-12-20T04:00:00Z'))).toBe(true); // 07:00 Addis
    expect(isDueTodayMorning(due, at('2026-12-20T11:00:00Z'))).toBe(true); // 14:00, 4 h left
  });
  it('not the day before, and not within 3 hours of the deadline', () => {
    expect(isDueTodayMorning(due, at('2026-12-19T15:00:00Z'))).toBe(false);
    expect(isDueTodayMorning(due, at('2026-12-20T12:30:00Z'))).toBe(false); // 2.5 h left
    expect(isDueTodayMorning(due, at('2026-12-20T16:00:00Z'))).toBe(false); // past
  });
  it('uses the Addis date, not the UTC date, for a deadline just after midnight', () => {
    const early = at('2026-12-20T21:30:00Z'); // 00:30 Addis on 21 December
    expect(isDueTodayMorning(early, at('2026-12-20T05:00:00Z'))).toBe(false); // still the 20th in Addis
  });
});
