import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo, clientAudit } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { PhoneNumber } from '../../../common/phone/phone-number';
import { addHours, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import { ChallengeIssued, OtpService } from '../../auth/application/otp.service';
import { SessionService } from '../../auth/application/session.service';
import type { Principal } from '../../auth/domain/principal';

/**
 * Phone change (docs/05 §3): step-up, OTP to the new number, alert to the old number.
 * On confirmation other sessions are revoked and payout accounts go back into cooldown.
 */
@Injectable()
export class PhoneChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async start(principal: Principal, newPhone: string, client: ClientInfo): Promise<ChallengeIssued> {
    const phone = PhoneNumber.parse(newPhone, this.config.get('PHONE_ALLOWED_PREFIXES'));
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: principal.userId } });
    if (user.phoneE164 === phone.e164) {
      throw new AppError('VALIDATION_FAILED', 'This is already your number', {}, [
        { field: 'newPhone', code: 'UNCHANGED' },
      ]);
    }
    const taken = await this.prisma.user.findUnique({
      where: { phoneE164: phone.e164 },
      select: { id: true },
    });
    if (taken) throw new AppError('PHONE_ALREADY_REGISTERED');

    const challenge = await this.otp.issue(
      {
        purpose: 'PHONE_CHANGE',
        phoneE164: phone.e164,
        userId: user.id,
        locale: user.preferredLocale,
        device: null,
      },
      { ip: client.ip, deliver: true },
    );
    await this.prisma.inTransaction(async (tx) => {
      await this.outbox.add(tx, {
        aggregateType: 'user',
        aggregateId: user.id,
        eventType: 'security.alert',
        payload: { userId: user.id, template: 'SECURITY_PHONE_CHANGED', toPhone: user.phoneE164 },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: user.id,
        action: 'user.phone_change_started',
        resourceType: 'user',
        resourceId: user.id,
        outcome: 'SUCCESS',
        changes: { newPhone: phone.masked },
        ...clientAudit(client),
      });
    });
    return challenge;
  }

  async confirm(principal: Principal, challengeId: string, code: string, client: ClientInfo): Promise<void> {
    const { continuationToken } = await this.otp.verify(challengeId, code);
    const ctx = await this.otp.consumeContinuation(continuationToken, 'PHONE_CHANGE');
    if (ctx.userId !== principal.userId)
      throw new AppError('OTP_INVALID', undefined, { attemptsRemaining: 0 });

    const now = this.clock.now();
    const cooldownUntil = addHours(now, this.config.get('PAYOUT_ACCOUNT_COOLDOWN_HOURS'));
    const others = await this.sessions.activeSessionIds(principal.userId, principal.sessionId);
    try {
      await this.prisma.inTransaction(async (tx) => {
        const before = await tx.user.findUniqueOrThrow({ where: { id: principal.userId } });
        await tx.user.update({
          where: { id: principal.userId },
          data: { phoneE164: ctx.phoneE164, phoneVerifiedAt: now, version: { increment: 1 } },
        });
        // Payout hold: accounts must sit out a fresh cooldown before receiving money.
        await tx.payoutAccount.updateMany({
          where: { userId: principal.userId, status: { in: ['ACTIVE', 'PENDING_COOLDOWN'] } },
          data: { status: 'PENDING_COOLDOWN', cooldownUntil },
        });
        await this.sessions.revoke(tx, { sessionIds: others }, 'PHONE_CHANGED');
        await this.audit.record(tx, {
          actorType: 'CUSTOMER',
          actorId: principal.userId,
          action: 'user.phone_changed',
          resourceType: 'user',
          resourceId: principal.userId,
          outcome: 'SUCCESS',
          changes: {
            from: before.phoneE164 ? PhoneNumber.parse(before.phoneE164).masked : null,
            to: PhoneNumber.parse(ctx.phoneE164).masked,
            sessionsRevoked: others.length,
          },
          ...clientAudit(client),
        });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppError('PHONE_ALREADY_REGISTERED');
      }
      throw err;
    }
    await this.sessions.denylist(others);
  }
}
