import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { addDays, addHours, Clock } from '../../../common/time/clock';
import type { TemplateKey } from '../domain/catalog';
import { formatAmount, formatDate } from '../domain/schedule';
import { NotificationsService } from './notifications.service';

/** Reminder offsets before the contribution deadline (docs/12 §5.2), largest first. */
export const REMINDER_OFFSETS: ReadonlyArray<{ hours: number; template: TemplateKey }> = [
  { hours: 48, template: 'CONTRIBUTION_REMINDER_48H' },
  { hours: 24, template: 'CONTRIBUTION_REMINDER_24H' },
  { hours: 2, template: 'CONTRIBUTION_REMINDER_2H' },
];

/**
 * The offset whose time has come for a deadline: the smallest offset already passed. After an
 * outage only the latest reminder goes out, never a burst of stale ones.
 */
export function dueReminder(dueAt: Date, now: Date): (typeof REMINDER_OFFSETS)[number] | null {
  if (dueAt.getTime() <= now.getTime()) return null;
  let found: (typeof REMINDER_OFFSETS)[number] | null = null;
  for (const o of REMINDER_OFFSETS) {
    if (addHours(dueAt, -o.hours).getTime() <= now.getTime()) found = o;
  }
  return found;
}

/** Addis Ababa is UTC+3 all year (no daylight saving). */
const ADDIS_OFFSET_MS = 3 * 3_600_000;
const addisDay = (d: Date) => new Date(d.getTime() + ADDIS_OFFSET_MS).toISOString().slice(0, 10);
const addisHour = (d: Date) => new Date(d.getTime() + ADDIS_OFFSET_MS).getUTCHours();

/** The "payment day today" reminder goes out from this hour (Addis Ababa) on the due date. */
export const DUE_TODAY_FROM_HOUR = 7;

/**
 * True on the morning of the payment day: the deadline falls on today's date in Addis Ababa, it is
 * at least DUE_TODAY_FROM_HOUR there, and the deadline is still 3 hours or more away (closer than
 * that, the 2-hour reminder speaks for itself).
 */
export function isDueTodayMorning(dueAt: Date, now: Date): boolean {
  return (
    addisDay(dueAt) === addisDay(now) &&
    addisHour(now) >= DUE_TODAY_FROM_HOUR &&
    dueAt.getTime() - now.getTime() >= 3 * 3_600_000
  );
}

/** Members hear that their Ekub is ending when the last turn's payout is this close. */
export const ENDING_NOTICE_DAYS = 7;

/** Daily reminders for an unpaid, overdue contribution stop after this many days (or at default). */
export const OVERDUE_REMINDER_DAYS = 14;
const DAY_MS = 86_400_000;

/** Whole days since the due date; 0 on the due day itself (the overdue notice covers that). */
export function daysLate(dueAt: Date, now: Date): number {
  return Math.floor((now.getTime() - dueAt.getTime()) / DAY_MS);
}

/** Ticks of the `notifications` queue that decide from the database what is due (docs/12 §1). */
@Injectable()
export class ReminderPlanner {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly notifications: NotificationsService,
  ) {}

  /** Unsettled obligations of collecting rounds with a deadline in the next 48 hours. */
  async planContributionReminders(): Promise<number> {
    const now = this.clock.now();
    const obligations = await this.prisma.contributionObligation.findMany({
      where: {
        status: 'DUE',
        dueAt: { gt: now, lte: addHours(now, 48) },
        round: { status: 'COLLECTING' },
      },
      include: { membership: { select: { userId: true } }, group: { select: { name: true } } },
      take: 2000,
    });
    let n = 0;
    for (const ob of obligations) {
      if (isDueTodayMorning(ob.dueAt, now)) {
        n += await this.notifications.notify({
          userId: ob.membership.userId,
          template: 'CONTRIBUTION_DUE_TODAY',
          vars: (locale) => ({
            groupName: ob.group.name,
            amount: formatAmount(ob.amountDue + ob.lateFeeDue),
            dueDate: formatDate(ob.dueAt, locale),
          }),
          dedupeKey: `due-today:${ob.id}`,
        });
      }
      const r = dueReminder(ob.dueAt, now);
      if (!r) continue;
      n += await this.notifications.notify({
        userId: ob.membership.userId,
        template: r.template,
        vars: (locale) => ({
          groupName: ob.group.name,
          amount: formatAmount(ob.amountDue + ob.lateFeeDue),
          dueDate: formatDate(ob.dueAt, locale),
        }),
        dedupeKey: `reminder:${ob.id}:T-${r.hours}h`,
        urgent: r.hours <= 2,
      });
    }
    return n;
  }

  /**
   * One reminder a day, by app and SMS, while a contribution stays OVERDUE: weak-internet members
   * still hear about it. It stops when they pay, when the obligation defaults, or after
   * OVERDUE_REMINDER_DAYS. The dedupe key carries the day, so the 15-minute tick sends one a day.
   */
  async planOverdueReminders(): Promise<number> {
    const now = this.clock.now();
    const obligations = await this.prisma.contributionObligation.findMany({
      where: {
        status: 'OVERDUE',
        dueAt: { lte: addDays(now, -1), gt: addDays(now, -(OVERDUE_REMINDER_DAYS + 1)) },
      },
      include: { membership: { select: { userId: true } }, group: { select: { name: true } } },
      take: 2000,
    });
    let n = 0;
    for (const ob of obligations) {
      const days = daysLate(ob.dueAt, now);
      if (days < 1 || days > OVERDUE_REMINDER_DAYS) continue;
      n += await this.notifications.notify({
        userId: ob.membership.userId,
        template: 'OBLIGATION_STILL_OVERDUE',
        vars: () => ({
          groupName: ob.group.name,
          amount: formatAmount(ob.amountDue + ob.lateFeeDue),
          days: String(days),
        }),
        dedupeKey: `overdue-daily:${ob.id}:D${days}`,
      });
    }
    return n;
  }

  /**
   * Active Ekubs whose last turn is paid out within ENDING_NOTICE_DAYS: each active member hears
   * once that the Ekub is ending, with the date.
   */
  async planEndingReminders(): Promise<number> {
    const now = this.clock.now();
    const rounds = await this.prisma.round.findMany({
      where: {
        scheduledPayoutAt: { gt: now, lte: addDays(now, ENDING_NOTICE_DAYS) },
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
        group: { status: 'ACTIVE' },
      },
      select: {
        groupId: true,
        roundNumber: true,
        scheduledPayoutAt: true,
        group: { select: { name: true } },
      },
      take: 2000,
    });
    if (!rounds.length) return 0;
    const last = await this.prisma.round.groupBy({
      by: ['groupId'],
      where: { groupId: { in: [...new Set(rounds.map((r) => r.groupId))] } },
      _max: { roundNumber: true },
    });
    const lastOf = new Map(last.map((l) => [l.groupId, l._max.roundNumber]));
    let n = 0;
    for (const r of rounds) {
      if (lastOf.get(r.groupId) !== r.roundNumber) continue;
      const members = await this.prisma.membership.findMany({
        where: { groupId: r.groupId, status: 'ACTIVE' },
        select: { id: true, userId: true },
      });
      for (const m of members) {
        n += await this.notifications.notify({
          userId: m.userId,
          template: 'EKUB_ENDING_SOON',
          vars: (locale) => ({ groupName: r.group.name, endDate: formatDate(r.scheduledPayoutAt, locale) }),
          dedupeKey: `ekub-ending:${m.id}`,
        });
      }
    }
    return n;
  }

  /** Paid subscriptions ending within three days (there is no automatic renewal). */
  async planSubscriptionReminders(): Promise<number> {
    const now = this.clock.now();
    const subs = await this.prisma.subscription.findMany({
      where: { status: 'ACTIVE', currentPeriodEnd: { gt: now, lte: addDays(now, 3) } },
      include: { plan: { select: { name: true } } },
      take: 2000,
    });
    let n = 0;
    for (const s of subs) {
      n += await this.notifications.notify({
        userId: s.userId,
        template: 'SUBSCRIPTION_EXPIRING',
        vars: (locale) => ({ planName: s.plan.name, endDate: formatDate(s.currentPeriodEnd, locale) }),
        dedupeKey: `subscription-expiring:${s.id}:${s.currentPeriodEnd.toISOString().slice(0, 10)}`,
      });
    }
    return n;
  }
}
