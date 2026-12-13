import { Inject, Injectable } from '@nestjs/common';
import type { Locale, OtpPurpose } from '@prisma/client';
import Redis from 'ioredis';
import { AppConfigService } from '../../../config/config.service';
import { AppError } from '../../../common/errors/app-error';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import {
  hmacSha256Hex,
  randomNumericCode,
  randomToken,
  safeEqualHex,
  sha256Hex,
} from '../../../common/security/crypto';
import { addSeconds, Clock } from '../../../common/time/clock';
import { CriticalSmsService } from '../../notifications/application/critical-sms.service';
import { CriticalTemplateKey } from '../../notifications/domain/sms-templates';

export interface DeviceInfo {
  installationId: string;
  platform: 'ANDROID' | 'IOS' | 'WEB';
  model?: string;
  osVersion?: string;
  appVersion?: string;
}

/** Context carried from an OTP challenge to the step that consumes its continuation token. */
export interface OtpContext {
  purpose: OtpPurpose;
  phoneE164: string;
  userId: string | null;
  locale: Locale;
  device: DeviceInfo | null;
}

export interface ChallengeIssued {
  challengeId: string;
  expiresAt: Date;
  resendAvailableAt: Date;
}

const CONTINUATION_TTL_SECONDS = 300;
const ctxKey = (challengeId: string) => `otp:ctx:${challengeId}`;
const contKey = (token: string) => `otp:cont:${sha256Hex(token)}`;

/**
 * One-time codes: 6 digits from a CSPRNG, stored only as HMAC(pepper, challengeId:code),
 * single use, attempt-capped, time-limited. Codes are never logged or returned.
 */
@Injectable()
export class OtpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly sms: CriticalSmsService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
  ) {}

  /**
   * Creates a challenge. When `deliver` is false (unknown account, existing-account
   * registration) no code is sent: the response is indistinguishable but unverifiable.
   */
  async issue(
    ctx: OtpContext,
    opts: { ip: string | null; deliver: boolean; alternateTemplate?: CriticalTemplateKey },
  ): Promise<ChallengeIssued> {
    const now = this.clock.now();
    const cooldown = this.config.get('OTP_RESEND_COOLDOWN_SECONDS');
    const recent = await this.prisma.otpChallenge.findFirst({
      where: {
        phoneE164: ctx.phoneE164,
        purpose: ctx.purpose,
        createdAt: { gt: addSeconds(now, -cooldown) },
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (recent) {
      const retryAt = addSeconds(recent.createdAt, cooldown);
      throw new AppError('OTP_RESEND_TOO_SOON', undefined, {
        retryAfterSeconds: Math.max(1, Math.ceil((retryAt.getTime() - now.getTime()) / 1000)),
      });
    }

    const code = randomNumericCode(6);
    const ttl = this.config.get('OTP_TTL_SECONDS');
    const expiresAt = addSeconds(now, ttl);
    const challenge = await this.prisma.otpChallenge.create({
      data: {
        phoneE164: ctx.phoneE164,
        userId: ctx.userId,
        purpose: ctx.purpose,
        // Placeholder replaced below: the hash binds the code to the challenge id.
        codeHash: '0'.repeat(64),
        maxAttempts: this.config.get('OTP_MAX_ATTEMPTS'),
        expiresAt,
        ipAddress: opts.ip,
      },
      select: { id: true },
    });
    const codeHash = opts.deliver ? this.hashCode(challenge.id, code) : sha256Hex(randomToken());
    await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { codeHash } });
    await this.redis.set(ctxKey(challenge.id), JSON.stringify(ctx), 'EX', ttl + 60);

    try {
      if (opts.deliver) {
        await this.sms.enqueue(
          {
            to: ctx.phoneE164,
            template: 'OTP_CODE',
            locale: ctx.locale,
            vars: { code, minutes: String(Math.round(ttl / 60)) },
          },
          `otp-${challenge.id}`,
        );
      } else if (opts.alternateTemplate) {
        await this.sms.enqueue(
          { to: ctx.phoneE164, template: opts.alternateTemplate, locale: ctx.locale, vars: {} },
          `otp-alt-${challenge.id}`,
        );
      }
    } catch (err) {
      // Nothing was sent: remove the challenge so the cooldown does not block a retry.
      await this.prisma.otpChallenge.delete({ where: { id: challenge.id } }).catch(() => undefined);
      await this.redis.del(ctxKey(challenge.id));
      throw err;
    }
    return { challengeId: challenge.id, expiresAt, resendAvailableAt: addSeconds(now, cooldown) };
  }

  /** Verifies a code; on success consumes the challenge and returns a single-use continuation token. */
  async verify(
    challengeId: string,
    code: string,
  ): Promise<{ continuationToken: string; purpose: OtpPurpose; expiresAt: Date }> {
    const now = this.clock.now();
    const challenge = await this.prisma.otpChallenge.findUnique({ where: { id: challengeId } });
    if (!challenge || challenge.consumedAt)
      throw new AppError('OTP_INVALID', undefined, { attemptsRemaining: 0 });
    if (challenge.expiresAt <= now) throw new AppError('OTP_EXPIRED');
    if (challenge.attempts >= challenge.maxAttempts) throw new AppError('OTP_ATTEMPTS_EXCEEDED');

    // Count the attempt before comparing (atomic; concurrent guesses cannot exceed the cap).
    const counted = await this.prisma.otpChallenge.updateMany({
      where: { id: challengeId, consumedAt: null, attempts: { lt: challenge.maxAttempts } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count !== 1) throw new AppError('OTP_ATTEMPTS_EXCEEDED');

    if (!/^\d{6}$/.test(code) || !safeEqualHex(challenge.codeHash, this.hashCode(challengeId, code))) {
      const remaining = Math.max(0, challenge.maxAttempts - (challenge.attempts + 1));
      throw new AppError('OTP_INVALID', undefined, { attemptsRemaining: remaining });
    }

    const consumed = await this.prisma.otpChallenge.updateMany({
      where: { id: challengeId, consumedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) throw new AppError('OTP_INVALID', undefined, { attemptsRemaining: 0 });

    const raw = await this.redis.get(ctxKey(challengeId));
    if (!raw) throw new AppError('OTP_EXPIRED');
    await this.redis.del(ctxKey(challengeId));

    const continuationToken = randomToken();
    await this.redis.set(contKey(continuationToken), raw, 'EX', CONTINUATION_TTL_SECONDS);
    return {
      continuationToken,
      purpose: challenge.purpose,
      expiresAt: addSeconds(now, CONTINUATION_TTL_SECONDS),
    };
  }

  /** Reads the context without consuming it (to validate input before committing). */
  async peekContinuation(token: string, purpose: OtpPurpose): Promise<OtpContext> {
    const raw =
      typeof token === 'string' && token.length <= 128 ? await this.redis.get(contKey(token)) : null;
    const ctx = raw ? (JSON.parse(raw) as OtpContext) : null;
    if (!ctx || ctx.purpose !== purpose) throw new AppError('CONTINUATION_TOKEN_INVALID');
    return ctx;
  }

  /** Atomically consumes a continuation token (single use). */
  async consumeContinuation(token: string, purpose: OtpPurpose): Promise<OtpContext> {
    const raw =
      typeof token === 'string' && token.length <= 128 ? await this.redis.getdel(contKey(token)) : null;
    const ctx = raw ? (JSON.parse(raw) as OtpContext) : null;
    if (!ctx || ctx.purpose !== purpose) throw new AppError('CONTINUATION_TOKEN_INVALID');
    return ctx;
  }

  private hashCode(challengeId: string, code: string): string {
    return hmacSha256Hex(this.config.hmacPepper, `otp:${challengeId}:${code}`);
  }
}
