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
  /** Payments each member makes before the round's pot goes out (default 1). */
  paymentsPerRound?: number;
}

/** One of a round's payments: its own opening, deadline and grace. */
export interface InstallmentSchedule {
  number: number;
  startsAt: Date;
  deadline: Date;
  graceEndsAt: Date;
}

export interface RoundSchedule {
  roundNumber: number;
  roundStartDate: string;
  startsAt: Date;
  /** The last payment's deadline and grace (the round's own, when it has one payment). */
  contributionDeadline: Date;
  graceEndsAt: Date;
  scheduledPayoutAt: Date;
  installments: InstallmentSchedule[];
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

/**
 * Round r holds `paymentsPerRound` payment periods: payment i opens at period
 * (r - 1) × k + (i - 1) from the anchor and has its own deadline and grace. The pot goes out
 * after the last payment's grace.
 */
export function computeSchedule(
  rules: ScheduleRules,
  fromRound = 1,
  anchor?: { roundNumber: number; date: string },
): RoundSchedule[] {
  const out: RoundSchedule[] = [];
  const base = anchor ?? { roundNumber: 1, date: rules.startDate };
  const k = Math.max(1, Math.trunc(rules.paymentsPerRound ?? 1));
  for (let r = fromRound; r <= rules.numberOfRounds; r++) {
    const installments: InstallmentSchedule[] = [];
    let roundStartDate = '';
    for (let i = 1; i <= k; i++) {
      const date = addPeriods(base.date, rules.frequency, (r - base.roundNumber) * k + (i - 1));
      if (i === 1) roundStartDate = date;
      const deadline = zonedToUtc(
        addDaysToDate(date, rules.deadlineOffsetDays),
        rules.deadlineLocalTime,
        rules.timezone,
      );
      installments.push({
        number: i,
        startsAt: zonedToUtc(date, '00:00', rules.timezone),
        deadline,
        graceEndsAt: new Date(deadline.getTime() + rules.gracePeriodHours * 3_600_000),
      });
    }
    const last = installments[installments.length - 1]!;
    const graceLocalDate = utcToZonedDate(last.graceEndsAt, rules.timezone);
    const scheduledPayoutAt = zonedToUtc(
      addDaysToDate(graceLocalDate, rules.payoutOffsetDays),
      PAYOUT_LOCAL_TIME,
      rules.timezone,
    );
    out.push({
      roundNumber: r,
      roundStartDate,
      startsAt: installments[0]!.startsAt,
      contributionDeadline: last.deadline,
      graceEndsAt: last.graceEndsAt,
      scheduledPayoutAt,
      installments,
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
 * invariant: each payment's start < its deadline, payments strictly increase, the last grace
 * < scheduledPayout <= the next round's first deadline, and rounds strictly increase.
 * Returns the first violation with its round.
 */
export function scheduleViolation(
  rounds: RoundSchedule[],
): { round: number; code: ScheduleViolation } | null {
  for (let i = 0; i < rounds.length; i++) {
    const r = rounds[i]!;
    if (!(r.startsAt < r.contributionDeadline))
      return { round: r.roundNumber, code: 'DEADLINE_NOT_AFTER_START' };
    for (let j = 0; j < r.installments.length; j++) {
      const p = r.installments[j]!;
      if (!(p.startsAt < p.deadline)) return { round: r.roundNumber, code: 'DEADLINE_NOT_AFTER_START' };
      const q = r.installments[j + 1];
      if (q && !(p.startsAt < q.startsAt)) return { round: r.roundNumber, code: 'ROUNDS_NOT_INCREASING' };
    }
    if (!(r.graceEndsAt < r.scheduledPayoutAt))
      return { round: r.roundNumber, code: 'PAYOUT_NOT_AFTER_GRACE' };
    const next = rounds[i + 1];
    if (next) {
      if (!(r.startsAt < next.startsAt)) return { round: r.roundNumber, code: 'ROUNDS_NOT_INCREASING' };
      if (r.scheduledPayoutAt > (next.installments[0]?.deadline ?? next.contributionDeadline)) {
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
