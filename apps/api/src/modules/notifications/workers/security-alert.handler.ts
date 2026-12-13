import { Processor } from '@nestjs/bullmq';
import { GracefulWorkerHost } from '../../../common/queue/graceful-worker-host';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Queues } from '../../../common/queue/queues';
import { CriticalTemplateKey } from '../domain/sms-templates';
import { CriticalSmsService } from '../application/critical-sms.service';

export interface SecurityAlertPayload {
  userId: string;
  template: CriticalTemplateKey;
  /** Overrides the account phone, e.g. alerting the old number during a phone change. */
  toPhone?: string;
}

const ALLOWED: ReadonlySet<CriticalTemplateKey> = new Set([
  'SECURITY_NEW_DEVICE',
  'SECURITY_ACCOUNT_LOCKED',
  'SECURITY_PIN_CHANGED',
  'SECURITY_SESSION_REUSE',
  'SECURITY_PHONE_CHANGED',
  'SECURITY_PAYOUT_ACCOUNT_ADDED',
]);

/** Consumes `security.alert` outbox events and sends an SMS to the account's phone. */
@Processor(Queues.NOTIFICATIONS, { concurrency: 20 })
export class SecurityAlertHandler extends GracefulWorkerHost {
  private readonly logger = new Logger('SecurityAlert');

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: CriticalSmsService,
  ) {
    super();
  }

  async process(job: Job<{ eventId: string; payload: SecurityAlertPayload }>): Promise<void> {
    if (job.name !== 'security.alert') return;
    const { userId, template, toPhone } = job.data.payload;
    if (!ALLOWED.has(template)) {
      this.logger.warn({ template }, 'unknown security template ignored');
      return;
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { phoneE164: true, preferredLocale: true },
    });
    const to = toPhone ?? user?.phoneE164;
    if (!user || !to) return;
    await this.sms.enqueue(
      { to, template, locale: user.preferredLocale, vars: {} },
      `security-${job.data.eventId}`,
    );
  }
}
