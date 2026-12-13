import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/persistence/prisma.service';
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

/**
 * Sends the SMS for a `security.alert` outbox event on the critical queue. Called by
 * NotificationEventsProcessor, which also creates the push and in-app notifications.
 */
@Injectable()
export class SecurityAlertHandler {
  private readonly logger = new Logger('SecurityAlert');

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: CriticalSmsService,
  ) {}

  async handle(eventId: string, payload: SecurityAlertPayload): Promise<void> {
    const { userId, template, toPhone } = payload;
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
    await this.sms.enqueue({ to, template, locale: user.preferredLocale, vars: {} }, `security-${eventId}`);
  }
}
