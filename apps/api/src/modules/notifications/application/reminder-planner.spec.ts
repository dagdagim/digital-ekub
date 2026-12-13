import { dueReminder } from './reminder-planner';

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
