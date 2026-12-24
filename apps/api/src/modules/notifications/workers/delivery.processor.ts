import { Processor } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Notification } from '@prisma/client';
import { Job } from 'bullmq';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { GracefulWorkerHost } from '../../../common/queue/graceful-worker-host';
import { Queues } from '../../../common/queue/queues';
import { Clock } from '../../../common/time/clock';
import { DeliveryJob } from '../application/notifications.service';
import { SmsMeter } from '../application/sms-meter';
import { TemplateStore } from '../application/template-store';
import { render } from '../domain/catalog';
import { PushSender } from '../infrastructure/push-sender';
import { SmsSender } from '../infrastructure/sms-sender';
import { TelegramApi } from '../infrastructure/telegram-api';

type Outcome = { status: 'SENT'; providerMessageId: string } | { status: 'SUPPRESSED'; reason: string };

/**
 * Sends one PENDING push or SMS notification. Retries (5×, exponential) come from the queue
 * defaults; the final failure marks the row FAILED and the job lands in the dead-letter table.
 */
@Processor(Queues.NOTIFICATION_DELIVERY, { concurrency: 20 })
export class NotificationDeliveryProcessor extends GracefulWorkerHost {
  private readonly logger = new Logger('NotificationDelivery');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly templates: TemplateStore,
    private readonly push: PushSender,
    private readonly sms: SmsSender,
    private readonly meter: SmsMeter,
    private readonly telegram: TelegramApi,
  ) {
    super();
  }

  async process(job: Job<DeliveryJob>): Promise<unknown> {
    const n = await this.prisma.notification.findUnique({ where: { id: job.data.notificationId } });
    if (!n || n.status !== 'PENDING' || n.channel === 'IN_APP') return { skipped: true };
    if (n.scheduledFor.getTime() > this.clock.now().getTime() + 5_000) return { early: true };
    try {
      const outcome =
        n.channel === 'PUSH'
          ? await this.sendPush(n)
          : n.channel === 'TELEGRAM'
            ? await this.sendTelegram(n)
            : await this.sendSms(n);
      await this.prisma.notification.updateMany({
        where: { id: n.id, status: 'PENDING' },
        data:
          outcome.status === 'SENT'
            ? {
                status: 'SENT',
                providerMessageId: outcome.providerMessageId,
                sentAt: this.clock.now(),
                attempts: { increment: 1 },
              }
            : { status: 'SUPPRESSED', lastError: outcome.reason, attempts: { increment: 1 } },
      });
      return outcome;
    } catch (err) {
      const final = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      await this.prisma.notification.updateMany({
        where: { id: n.id, status: 'PENDING' },
        data: {
          attempts: { increment: 1 },
          lastError: (err as Error).message.slice(0, 500),
          ...(final && { status: 'FAILED' }),
        },
      });
      throw err;
    }
  }

  private async text(n: Notification): Promise<{ title: string; body: string }> {
    const t = await this.templates.text(n.templateKey, n.locale, n.channel, n.templateVersion);
    const vars = (n.variables ?? {}) as Record<string, string>;
    return { title: render(t.title ?? '', vars), body: render(t.body, vars) };
  }

  private async sendPush(n: Notification): Promise<Outcome> {
    const devices = await this.prisma.device.findMany({
      where: { userId: n.userId, revokedAt: null, fcmToken: { not: null } },
      select: { id: true, fcmToken: true },
    });
    if (devices.length === 0) return { status: 'SUPPRESSED', reason: 'NO_PUSH_TOKEN' };
    const { title, body } = await this.text(n);
    let sent: string | null = null;
    for (const d of devices) {
      const res = await this.push.send({
        token: d.fcmToken!,
        title,
        body,
        data: { notificationId: n.id, templateKey: n.templateKey },
      });
      if (res.ok) sent ??= res.messageId;
      else {
        // Stale token (docs/12 §5.1): prune it so we stop sending to an uninstalled app.
        await this.prisma.device.updateMany({
          where: { id: d.id, fcmToken: d.fcmToken },
          data: { fcmToken: null },
        });
        this.logger.log({ deviceId: d.id }, 'pruned unregistered push token');
      }
    }
    return sent
      ? { status: 'SENT', providerMessageId: sent }
      : { status: 'SUPPRESSED', reason: 'NO_PUSH_TOKEN' };
  }

  /** The linked Telegram chat; a person who blocked the bot is unlinked. */
  private async sendTelegram(n: Notification): Promise<Outcome> {
    if (!this.telegram.enabled) return { status: 'SUPPRESSED', reason: 'TELEGRAM_OFF' };
    const link = await this.prisma.telegramLink.findUnique({ where: { userId: n.userId } });
    if (!link) return { status: 'SUPPRESSED', reason: 'NO_TELEGRAM' };
    const { title, body } = await this.text(n);
    const res = await this.telegram.sendMessage(link.chatId, title ? `${title}\n${body}` : body);
    if (res.ok) return { status: 'SENT', providerMessageId: res.messageId ?? 'telegram' };
    if (res.blocked) {
      await this.prisma.telegramLink.deleteMany({ where: { id: link.id, chatId: link.chatId } });
      return { status: 'SUPPRESSED', reason: 'TELEGRAM_BLOCKED' };
    }
    throw new Error('telegram send failed');
  }

  private async sendSms(n: Notification): Promise<Outcome> {
    const user = await this.prisma.user.findUnique({ where: { id: n.userId }, select: { phoneE164: true } });
    if (!user?.phoneE164) return { status: 'SUPPRESSED', reason: 'NO_PHONE' };
    const { body } = await this.text(n);
    const res = await this.sms.send({ to: user.phoneE164, body });
    await this.meter.count(this.clock.now());
    return { status: 'SENT', providerMessageId: res.providerMessageId };
  }
}
