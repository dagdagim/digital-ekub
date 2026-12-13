import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { authenticator } from 'otplib';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo } from '../../../common/http/client-info';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { FieldCipher } from '../../../common/security/field-cipher';
import { addMinutes, addSeconds, Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../domain/principal';
import { clientAudit } from '../../../common/http/client-info';
import { SecretHasher } from './pin.service';
import { IssuedTokens, SessionService } from './session.service';
import { PermissionService } from '../../access-control/application/permission.service';

authenticator.options = { step: 30, window: 1, digits: 6 };

export const totpAad = (userId: string) => `totp:${userId}`;

/**
 * Staff authentication: email + password (argon2id) + mandatory TOTP.
 * Only reachable through the internal admin ingress (ADMIN_ROUTES_ENABLED pods).
 * Reuses the credential failure counter and lock fields.
 */
@Injectable()
export class StaffAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: SecretHasher,
    private readonly cipher: FieldCipher,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
    private readonly permissions: PermissionService,
  ) {}

  async login(
    input: { email: string; password: string; totp: string },
    client: ClientInfo,
  ): Promise<IssuedTokens> {
    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email }, include: { credential: true } });
    const cred = user?.kind === 'STAFF' ? user.credential : null;
    const now = this.clock.now();

    if (cred?.pinLockedUntil && cred.pinLockedUntil > now) {
      throw new AppError('ACCOUNT_LOCKED', undefined, { retryAt: cred.pinLockedUntil.toISOString() });
    }
    const passwordOk = await this.hasher.verify(cred?.passwordHash, input.password);
    const totpOk =
      passwordOk && user && cred ? await this.checkTotp(user.id, cred.totpSecretEnc, input.totp) : false;

    if (!user || !cred || !passwordOk || !totpOk) {
      if (user && cred) await this.countFailure(user.id, client);
      throw new AppError('INVALID_CREDENTIALS');
    }
    if (user.status === 'SUSPENDED') throw new AppError('ACCOUNT_SUSPENDED');
    if (user.status !== 'ACTIVE') throw new AppError('INVALID_CREDENTIALS');

    return this.prisma.inTransaction(async (tx) => {
      await tx.userCredential.update({
        where: { userId: user.id },
        data: { failedPinAttempts: 0, pinLockedUntil: null },
      });
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
      const tokens = await this.sessions.create(tx, {
        userId: user.id,
        kind: 'STAFF',
        audience: 'ADMIN',
        deviceId: null,
        client,
      });
      // A fresh staff login counts as step-up for the first minutes of the session.
      await tx.session.update({ where: { id: tokens.sessionId }, data: { stepUpAt: now } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: user.id,
        action: 'admin.auth.login',
        resourceType: 'session',
        resourceId: tokens.sessionId,
        outcome: 'SUCCESS',
        ...clientAudit(client),
      });
      return tokens;
    });
  }

  async me(principal: Principal) {
    const session = await this.prisma.session.findUniqueOrThrow({
      where: { id: principal.sessionId },
      select: { stepUpAt: true, absoluteExpiresAt: true, user: { select: { email: true } } },
    });
    const [roles, permissions] = await Promise.all([
      this.permissions.roleKeysOf(principal.userId),
      this.permissions.permissionsOf(principal.userId),
    ]);
    const stepUpExpiresAt = session.stepUpAt
      ? addSeconds(session.stepUpAt, this.config.get('STEP_UP_TTL_SECONDS'))
      : null;
    return {
      userId: principal.userId,
      email: session.user.email ?? '',
      roles,
      permissions: [...permissions].sort(),
      stepUpExpiresAt: stepUpExpiresAt && stepUpExpiresAt > this.clock.now() ? stepUpExpiresAt : null,
      sessionExpiresAt: session.absoluteExpiresAt,
    };
  }

  async stepUp(principal: Principal, totp: string, client: ClientInfo): Promise<{ stepUpExpiresAt: Date }> {
    const cred = await this.prisma.userCredential.findUnique({ where: { userId: principal.userId } });
    if (!cred || !(await this.checkTotp(principal.userId, cred.totpSecretEnc, totp))) {
      await this.countFailure(principal.userId, client);
      throw new AppError('INVALID_CREDENTIALS');
    }
    const now = this.clock.now();
    await this.prisma.session.update({ where: { id: principal.sessionId }, data: { stepUpAt: now } });
    return { stepUpExpiresAt: addSeconds(now, this.config.get('STEP_UP_TTL_SECONDS')) };
  }

  /** Verifies a TOTP code and blocks its reuse within the validity window. */
  private async checkTotp(userId: string, secretEnc: Uint8Array | null, code: string): Promise<boolean> {
    if (!secretEnc || !/^\d{6}$/.test(code)) return false;
    const secret = this.cipher.decrypt(secretEnc, totpAad(userId));
    if (!authenticator.check(code, secret)) return false;
    const fresh = await this.redis.set(`totp:used:${userId}:${code}`, '1', 'EX', 120, 'NX');
    return fresh === 'OK';
  }

  private async countFailure(userId: string, client: ClientInfo): Promise<void> {
    const max = this.config.get('PIN_MAX_ATTEMPTS');
    await this.prisma.inTransaction(async (tx) => {
      const updated = await tx.userCredential.update({
        where: { userId },
        data: { failedPinAttempts: { increment: 1 } },
        select: { failedPinAttempts: true },
      });
      if (updated.failedPinAttempts % max === 0) {
        await tx.userCredential.update({
          where: { userId },
          data: { pinLockedUntil: addMinutes(this.clock.now(), this.config.get('PIN_LOCK_MINUTES')) },
        });
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: userId,
        action: 'admin.auth.login',
        resourceType: 'user',
        resourceId: userId,
        outcome: 'DENIED',
        reason: 'INVALID_CREDENTIALS',
        ...clientAudit(client),
      });
    });
  }
}
