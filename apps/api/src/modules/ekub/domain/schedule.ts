import type { ContributionFrequency } from '@prisma/client';

/**
 * Deterministic round schedule (docs/06 §6). Dates are calendar dates in the group's timezone
 * (Africa/Addis_Ababa in v1); instants are UTC.
 */
export interface ScheduleRules {
  startDate: string; // YYYY-MM-DD, local
  frequency: ContributionFrequency;
  numberOfRounds: number;
  deadlineOffsetDays: number;
  deadlineLocalTime: string; // HH:mm
  gracePeriodHours: number;
  payoutOffsetDays: number;
  timezone: string;
}

export interface RoundSchedule {
  roundNumber: number;
  roundStartDate: string;
  startsAt: Date;
  contributionDeadline: Date;
  graceEndsAt: Date;
  scheduledPayoutAt: Date;
}

export const PAYOUT_LOCAL_TIME = '09:00';

/** Longest deadline offset that keeps the deadline inside its own period. */
export function maxDeadlineOffsetDays(frequency: ContributionFrequency): number {
  switch (frequency) {
    case 'DAILY':
      return 0;
    case 'WEEKLY':
      return 6;
    case 'BIWEEKLY':
      return 13;
    case 'MONTHLY':
      return 27;
  }
}

export function computeSchedule(
  rules: ScheduleRules,
  fromRound = 1,
  anchor?: { roundNumber: number; date: string },
): RoundSchedule[] {
  const out: RoundSchedule[] = [];
  const base = anchor ?? { roundNumber: 1, date: rules.startDate };
  for (let r = fromRound; r <= rules.numberOfRounds; r++) {
    const roundStartDate = addPeriods(base.date, rules.frequency, r - base.roundNumber);
    const startsAt = zonedToUtc(roundStartDate, '00:00', rules.timezone);
    const contributionDeadline = zonedToUtc(
      addDaysToDate(roundStartDate, rules.deadlineOffsetDays),
      rules.deadlineLocalTime,
      rules.timezone,
    );
    const graceEndsAt = new Date(contributionDeadline.getTime() + rules.gracePeriodHours * 3_600_000);
    const graceLocalDate = utcToZonedDate(graceEndsAt, rules.timezone);
    const scheduledPayoutAt = zonedToUtc(
      addDaysToDate(graceLocalDate, rules.payoutOffsetDays),
      PAYOUT_LOCAL_TIME,
      rules.timezone,
    );
    out.push({
      roundNumber: r,
      roundStartDate,
      startsAt,
      contributionDeadline,
      graceEndsAt,
      scheduledPayoutAt,
    });
  }
  return out;
}

export type ScheduleViolation =
  | 'DEADLINE_NOT_AFTER_START'
  | 'PAYOUT_NOT_AFTER_GRACE'
  | 'PAYOUT_AFTER_NEXT_DEADLINE'
  | 'ROUNDS_NOT_INCREASING';

/**
 * invariant: startsAt < deadline <= graceEndsAt < scheduledPayout <= next round's deadline,
 * and rounds strictly increase. Returns the first violation with its round.
 */
export function scheduleViolation(
  rounds: RoundSchedule[],
): { round: number; code: ScheduleViolation } | null {
  for (let i = 0; i < rounds.length; i++) {
    const r = rounds[i]!;
    if (!(r.startsAt < r.contributionDeadline))
      return { round: r.roundNumber, code: 'DEADLINE_NOT_AFTER_START' };
    if (!(r.graceEndsAt < r.scheduledPayoutAt))
      return { round: r.roundNumber, code: 'PAYOUT_NOT_AFTER_GRACE' };
    const next = rounds[i + 1];
    if (next) {
      if (!(r.startsAt < next.startsAt)) return { round: r.roundNumber, code: 'ROUNDS_NOT_INCREASING' };
      if (r.scheduledPayoutAt > next.contributionDeadline) {
        return { round: r.roundNumber, code: 'PAYOUT_AFTER_NEXT_DEADLINE' };
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Calendar helpers (pure; dates as YYYY-MM-DD strings to avoid local-time drift)
// ---------------------------------------------------------------------------

export function parseDate(date: string): { y: number; m: number; d: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new Error(`invalid date ${date}`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const { y, m, d } = parseDate(date);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function formatDate(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function addDaysToDate(date: string, days: number): string {
  const { y, m, d } = parseDate(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return formatDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** MONTHLY keeps the anchor's day of month, clamped to the month's last day (Jan 31 → Feb 28 → Mar 31). */
export function addPeriods(anchor: string, frequency: ContributionFrequency, n: number): string {
  switch (frequency) {
    case 'DAILY':
      return addDaysToDate(anchor, n);
    case 'WEEKLY':
      return addDaysToDate(anchor, 7 * n);
    case 'BIWEEKLY':
      return addDaysToDate(anchor, 14 * n);
    case 'MONTHLY': {
      const { y, m, d } = parseDate(anchor);
      const monthIndex = m - 1 + n;
      const ty = y + Math.floor(monthIndex / 12);
      const tm = (((monthIndex % 12) + 12) % 12) + 1;
      return formatDate(ty, tm, Math.min(d, daysInMonth(ty, tm)));
    }
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(tz, f);
  }
  return f;
}

function zonedParts(
  instant: Date,
  tz: string,
): { y: number; m: number; d: number; h: number; mi: number; s: number } {
  const parts = Object.fromEntries(
    formatter(tz)
      .formatToParts(instant)
      .map((p) => [p.type, p.value]),
  );
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    d: Number(parts.day),
    h: Number(parts.hour),
    mi: Number(parts.minute),
    s: Number(parts.second),
  };
}

/** Offset (ms) of `tz` from UTC at `instant`. */
function offsetMs(instant: Date, tz: string): number {
  const p = zonedParts(instant, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Local wall time in `tz` → UTC instant (two passes handle offset changes). */
export function zonedToUtc(date: string, time: string, tz: string): Date {
  const { y, m, d } = parseDate(date);
  const [h, mi] = time.split(':').map(Number) as [number, number];
  const wall = Date.UTC(y, m - 1, d, h, mi);
  let guess = wall - offsetMs(new Date(wall), tz);
  guess = wall - offsetMs(new Date(guess), tz);
  return new Date(guess);
}

/** Calendar date of an instant in `tz`. */
export function utcToZonedDate(instant: Date, tz: string): string {
  const p = zonedParts(instant, tz);
  return formatDate(p.y, p.m, p.d);
}
