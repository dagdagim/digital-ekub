import { nextDailyRun, ScheduleRegistry } from './db-queue';

describe('nextDailyRun', () => {
  const ADDIS = 'Africa/Addis_Ababa'; // UTC+3, no daylight saving

  it('returns the same day when the time is still ahead in the zone', () => {
    // 2026-12-23 20:00 UTC = 23:00 Addis; next 02:00 Addis = 2026-12-23 23:00 UTC
    expect(nextDailyRun('0 0 2 * * *', ADDIS, new Date('2026-12-23T20:00:00Z')).toISOString()).toBe(
      '2026-12-23T23:00:00.000Z',
    );
  });

  it('rolls over to the next day once the time has passed, and is strictly after', () => {
    const at = new Date('2026-12-23T23:00:00Z'); // exactly 02:00 Addis on the 24th
    expect(nextDailyRun('0 0 2 * * *', ADDIS, at).toISOString()).toBe('2026-12-24T23:00:00.000Z');
  });

  it('defaults to UTC and honours seconds and minutes', () => {
    expect(nextDailyRun('30 15 3 * * *', undefined, new Date('2026-01-01T00:00:00Z')).toISOString()).toBe(
      '2026-01-01T03:15:30.000Z',
    );
  });

  it('rejects patterns other than a daily time', () => {
    expect(() => nextDailyRun('*/5 * * * * *', ADDIS, new Date())).toThrow(/unsupported/);
    expect(() => nextDailyRun('0 0 25 * * *', ADDIS, new Date())).toThrow(/invalid/);
  });
});

describe('ScheduleRegistry', () => {
  it('keeps the last definition per queue and scheduler id', () => {
    const r = new ScheduleRegistry();
    r.set({ queue: 'q', schedulerId: 'a', repeat: { every: 1000 }, jobName: 'a', data: {} });
    r.set({ queue: 'q', schedulerId: 'a', repeat: { every: 2000 }, jobName: 'a', data: {} });
    r.set({ queue: 'other', schedulerId: 'a', repeat: { every: 1000 }, jobName: 'a', data: {} });
    expect(r.all()).toHaveLength(2);
    expect(r.all().find((d) => d.queue === 'q')!.repeat.every).toBe(2000);
  });

  it('fails fast on an unsupported cron pattern or a missing interval', () => {
    const r = new ScheduleRegistry();
    expect(() =>
      r.set({ queue: 'q', schedulerId: 'b', repeat: { pattern: '0 */2 * * * *' }, jobName: 'b', data: {} }),
    ).toThrow();
    expect(() => r.set({ queue: 'q', schedulerId: 'c', repeat: {}, jobName: 'c', data: {} })).toThrow();
  });
});
