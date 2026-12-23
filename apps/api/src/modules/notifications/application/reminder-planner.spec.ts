import { daysLate, dueReminder, REMINDER_OFFSETS } from './reminder-planner';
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
