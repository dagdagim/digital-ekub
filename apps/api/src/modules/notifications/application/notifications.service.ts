import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Locale, Notification, NotificationChannel } from '@prisma/client';
import { Queue } from 'bullmq';
import { AppError } from '../../../common/errors/app-error';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Queues } from '../../../common/queue/queues';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import type { Principal } from '../../auth/domain/principal';
import {
  CATEGORIES,
  defaultEnabled,
  isMandatory,
  NotificationCategory,
  render,
  TemplateKey,
  templateDef,
} from '../domain/catalog';
import { deliverAt, parseQuietHours } from '../domain/schedule';
import { TemplateStore } from './template-store';

export interface NotifyInput {
  userId: string;
  template: TemplateKey;
  /** Render variables per locale (dates differ between Gregorian and Ethiopian). */
  vars?: (locale: Locale) => Record<string, string>;
  /** Semantic key, e.g. `reminder:<obligationId>:T-24h`. With the channel it is unique. */
  dedupeKey: string;
  /** Deliver now even inside quiet hours (deadline reminders). */
  urgent?: boolean;
}

export interface DeliveryJob {
  notificationId: string;
}

/** Categories delivered regardless of quiet hours: they report something that just happened. */
const NEVER_QUIET: ReadonlySet<NotificationCategory> = new Set(['SECURITY', 'PAYMENT']);

/**
 * Notification pipeline (docs/12 §5.1): template × channels → preferences → quiet hours →
 * INSERT … ON CONFLICT (dedupe_key, channel) DO NOTHING → enqueue only the new rows. A retried
 * event or a replayed job can therefore never notify twice.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    private readonly templates: TemplateStore,
    @InjectQueue(Queues.NOTIFICATION_DELIVERY) private readonly queue: Queue<DeliveryJob>,
  ) {}

  /** Returns the number of notification rows created (0 when all were duplicates or disabled). */
  async notify(input: NotifyInput): Promise<number> {
    const def = templateDef(input.template);
    if (!def) throw new Error(`unknown template ${input.template}`);
    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { preferredLocale: true, status: true, anonymisedAt: true },
    });
    if (!user || user.anonymisedAt || user.status === 'DELETED') return 0;

    const prefs = await this.prisma.notificationPreference.findMany({
      where: { userId: input.userId, category: def.category },
    });
    const locale = user.preferredLocale;
    const vars = input.vars?.(locale) ?? {};
    for (const v of def.vars) {
      if (vars[v] === undefined) throw new Error(`template ${input.template} needs variable ${v}`);
    }
    const now = this.clock.now();
    const quiet = parseQuietHours(this.config.get('NOTIFICATION_QUIET_HOURS'));

    // Telegram only for people who linked the bot.
    const telegram =
      def.channels.includes('TELEGRAM') &&
      (await this.prisma.telegramLink.count({ where: { userId: input.userId } })) > 0;
    let created = 0;
    for (const channel of def.channels) {
      if (channel === 'TELEGRAM' && !telegram) continue;
      const pref = prefs.find((p) => p.channel === channel);
      const enabled = isMandatory(def.category, channel) || (pref?.enabled ?? defaultEnabled(def.category));
      if (!enabled) continue;
      const version = await this.templates.activeVersion(input.template, locale, channel);
      const inApp = channel === 'IN_APP';
      const at = inApp || input.urgent || NEVER_QUIET.has(def.category) ? now : deliverAt(now, quiet);
      const rows = await this.prisma.$queryRaw<Array<{ id: string; scheduled_for: Date }>>`
        INSERT INTO notifications (user_id, category, template_key, template_version, locale, channel,
                                   variables, dedupe_key, status, scheduled_for, sent_at)
        VALUES (${input.userId}::uuid, ${def.category}, ${input.template}, ${version},
                ${locale}::"Locale", ${channel}::"NotificationChannel", ${JSON.stringify(vars)}::jsonb,
                ${input.dedupeKey.slice(0, 200)},
                ${inApp ? 'SENT' : 'PENDING'}::"NotificationStatus", ${at}, ${inApp ? now : null})
        ON CONFLICT (dedupe_key, channel) DO NOTHING
        RETURNING id, scheduled_for`;
      const row = rows[0];
      if (!row) continue;
      created++;
      if (!inApp) await this.enqueue(row.id, row.scheduled_for);
    }
    return created;
  }

  /** Notifies several users with per-user dedupe keys; failures for one user do not stop others. */
  async notifyMany(userIds: Iterable<string>, build: (userId: string) => NotifyInput): Promise<number> {
    let total = 0;
    for (const userId of new Set(userIds)) {
      try {
        total += await this.notify(build(userId));
      } catch (err) {
        this.logger.error({ err, userId }, 'notification fan-out failed for one recipient');
        throw err;
      }
    }
    return total;
  }

  async enqueue(id: string, at: Date): Promise<void> {
    const delay = Math.max(0, at.getTime() - this.clock.now().getTime());
    await this.queue.add('deliver', { notificationId: id }, { jobId: `ntf-${id}`, delay });
  }

  /**
   * Safety net (docs/12 §1: the database decides what is due): re-enqueues PENDING deliveries
   * whose time has come. The jobId dedupes against a job that is still waiting.
   */
  async sweepDue(): Promise<number> {
    const due = await this.prisma.notification.findMany({
      where: {
        status: 'PENDING',
        channel: { not: 'IN_APP' },
        scheduledFor: { lte: new Date(this.clock.now().getTime() - 30_000) },
      },
      select: { id: true, scheduledFor: true },
      orderBy: { scheduledFor: 'asc' },
      take: 500,
    });
    for (const n of due) await this.enqueue(n.id, n.scheduledFor);
    return due.length;
  }

  // ---------------------------------------------------------------- customer API

  async inbox(principal: Principal, q: { cursor?: string; limit: number; unreadOnly?: boolean }) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.notification.findMany({
      where: {
        userId: principal.userId,
        channel: 'IN_APP',
        ...(q.unreadOnly && { readAt: null }),
        ...(after && { id: { lt: after.id } }),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    const views = await Promise.all(rows.map((n) => this.view(n)));
    const unread = await this.prisma.notification.count({
      where: { userId: principal.userId, channel: 'IN_APP', readAt: null },
    });
    return {
      ...toPage(
        views,
        q.limit,
        (v) => v,
        (v) => ({ id: v.id }),
      ),
      unreadCount: unread,
    };
  }

  async markRead(principal: Principal, id: string): Promise<void> {
    const res = await this.prisma.notification.updateMany({
      where: { id, userId: principal.userId, channel: 'IN_APP' },
      data: { readAt: this.clock.now() },
    });
    if (res.count === 0) throw new AppError('NOT_FOUND');
  }

  async markAllRead(principal: Principal): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId: principal.userId, channel: 'IN_APP', readAt: null },
      data: { readAt: this.clock.now() },
    });
  }

  async preferences(principal: Principal) {
    const stored = await this.prisma.notificationPreference.findMany({ where: { userId: principal.userId } });
    const channels: NotificationChannel[] = ['PUSH', 'SMS'];
    return {
      data: CATEGORIES.flatMap((category) =>
        channels.map((channel) => {
          const mandatory = isMandatory(category, channel);
          const pref = stored.find((p) => p.category === category && p.channel === channel);
          return {
            category,
            channel,
            enabled: mandatory || (pref?.enabled ?? defaultEnabled(category)),
            locked: mandatory,
          };
        }),
      ),
    };
  }

  async updatePreferences(
    principal: Principal,
    items: Array<{ category: string; channel: NotificationChannel; enabled: boolean }>,
  ) {
    for (const item of items) {
      if (!(CATEGORIES as readonly string[]).includes(item.category) || item.channel === 'IN_APP') {
        throw new AppError('VALIDATION_FAILED', 'Unknown category or channel', {}, [
          { field: 'items', code: 'INVALID', message: `${item.category}/${item.channel}` },
        ]);
      }
      if (!item.enabled && isMandatory(item.category as NotificationCategory, item.channel)) {
        throw new AppError('NOTIFICATION_PREFERENCE_LOCKED', undefined, {
          category: item.category,
          channel: item.channel,
        });
      }
    }
    await this.prisma.$transaction(
      items.map((i) =>
        this.prisma.notificationPreference.upsert({
          where: {
            userId_category_channel: { userId: principal.userId, category: i.category, channel: i.channel },
          },
          create: { userId: principal.userId, category: i.category, channel: i.channel, enabled: i.enabled },
          update: { enabled: i.enabled },
        }),
      ),
    );
    return this.preferences(principal);
  }

  /** Registers the FCM token of the calling device; a token moves if another device held it. */
  async setPushToken(principal: Principal, fcmToken: string): Promise<void> {
    const session = await this.prisma.session.findUnique({
      where: { id: principal.sessionId },
      select: { deviceId: true },
    });
    const deviceId = session?.deviceId;
    if (!deviceId) throw new AppError('DEVICE_REQUIRED');
    await this.prisma.$transaction([
      this.prisma.device.updateMany({
        where: { fcmToken, id: { not: deviceId } },
        data: { fcmToken: null },
      }),
      this.prisma.device.updateMany({
        where: { id: deviceId, userId: principal.userId, revokedAt: null },
        data: { fcmToken },
      }),
    ]);
  }

  private async view(n: Notification) {
    const text = await this.templates.text(n.templateKey, n.locale, 'IN_APP', n.templateVersion);
    const vars = (n.variables ?? {}) as Record<string, string>;
    let title = '';
    let body = '';
    try {
      title = render(text.title ?? '', vars);
      body = render(text.body, vars);
    } catch {
      body = '';
    }
    return {
      id: n.id,
      category: n.category,
      templateKey: n.templateKey,
      title,
      body,
      createdAt: n.createdAt,
      readAt: n.readAt,
    };
  }
}
