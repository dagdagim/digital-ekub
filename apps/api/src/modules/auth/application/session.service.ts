import { Inject, Injectable } from '@nestjs/common';
import type { SessionAudience, UserKind } from '@prisma/client';
import Redis from 'ioredis';
import { AppConfigService } from '../../../config/config.service';
import { AppError } from '../../../common/errors/app-error';
import { ClientInfo } from '../../../common/http/client-info';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { randomToken, sha256Hex } from '../../../common/security/crypto';
import { addDays, addHours, Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import { revokedSessionKey } from '../api/guards';
import { TokenService } from './token.service';

export interface IssuedTokens {
  accessToken: string;
  accessTokenExpiresAt: Date;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  sessionId: string;
}

/**
 * Sessions are refresh-token families. Refresh tokens are opaque, stored hashed,
 * rotated on every use; presenting a used token revokes the whole family.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
  ) {}

  absoluteExpiry(audience: SessionAudience, from: Date): Date {
    switch (audience) {
      case 'APP':
        return addDays(from, this.config.get('SESSION_APP_DAYS'));
      case 'WEB':
        return addHours(from, this.config.get('SESSION_WEB_HOURS'));
      case 'ADMIN':
        return addHours(from, this.config.get('SESSION_ADMIN_HOURS'));
    }
  }

  /** Creates a session + first refresh token inside the caller's transaction. */
  async create(
    tx: Tx,
    p: {
      userId: string;
      kind: UserKind;
      audience: SessionAudience;
      deviceId: string | null;
      client: ClientInfo;
    },
  ): Promise<IssuedTokens> {
    const now = this.clock.now();
    const absoluteExpiresAt = this.absoluteExpiry(p.audience, now);
    const session = await tx.session.create({
      data: {
        userId: p.userId,
        deviceId: p.deviceId,
        audience: p.audience,
        ipAddress: p.client.ip,
        userAgent: p.client.userAgent,
        absoluteExpiresAt,
        lastUsedAt: now,
      },
      select: { id: true },
    });
    const refreshToken = randomToken();
    await tx.refreshToken.create({
      data: { sessionId: session.id, tokenHash: sha256Hex(refreshToken), expiresAt: absoluteExpiresAt },
    });
    const access = await this.tokens.issue({
      userId: p.userId,
      sessionId: session.id,
      kind: p.kind,
      audience: p.audience,
    });
    return { ...access, refreshToken, refreshTokenExpiresAt: absoluteExpiresAt, sessionId: session.id };
  }

  /** `audiences`: the public endpoint refreshes APP/WEB only; ADMIN uses the internal endpoint. */
  async refresh(
    refreshToken: string,
    client: ClientInfo,
    audiences: SessionAudience[],
  ): Promise<IssuedTokens> {
    if (typeof refreshToken !== 'string' || refreshToken.length < 20 || refreshToken.length > 128) {
      throw new AppError('REFRESH_TOKEN_INVALID');
    }
    const now = this.clock.now();
    const token = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256Hex(refreshToken) },
      include: { session: { include: { user: { select: { id: true, kind: true, status: true } } } } },
    });
    if (!token || !audiences.includes(token.session.audience)) throw new AppError('REFRESH_TOKEN_INVALID');
    const { session } = token;

    if (token.usedAt) {
      await this.handleReuse(session.id, session.userId, client);
      throw new AppError('SESSION_REVOKED');
    }
    if (session.revokedAt) throw new AppError('SESSION_REVOKED');
    if (token.expiresAt <= now || session.absoluteExpiresAt <= now)
      throw new AppError('REFRESH_TOKEN_INVALID');
    if (session.user.status === 'SUSPENDED') throw new AppError('ACCOUNT_SUSPENDED');
    if (session.user.status !== 'ACTIVE') throw new AppError('SESSION_REVOKED');

    const next = randomToken();
    const rotated = await this.prisma.inTransaction(async (tx) => {
      const marked = await tx.refreshToken.updateMany({
        where: { id: token.id, usedAt: null },
        data: { usedAt: now },
      });
      if (marked.count !== 1) return false; // lost a race: someone else used it first
      const created = await tx.refreshToken.create({
        data: { sessionId: session.id, tokenHash: sha256Hex(next), expiresAt: session.absoluteExpiresAt },
        select: { id: true },
      });
      await tx.refreshToken.update({ where: { id: token.id }, data: { replacedById: created.id } });
      await tx.session.update({ where: { id: session.id }, data: { lastUsedAt: now } });
      return true;
    });
    if (!rotated) {
      await this.handleReuse(session.id, session.userId, client);
      throw new AppError('SESSION_REVOKED');
    }

    const access = await this.tokens.issue({
      userId: session.userId,
      sessionId: session.id,
      kind: session.user.kind,
      audience: session.audience,
    });
    return {
      ...access,
      refreshToken: next,
      refreshTokenExpiresAt: session.absoluteExpiresAt,
      sessionId: session.id,
    };
  }

  /** Revokes sessions in the DB and denylists them for the remaining access-token lifetime. */
  async revoke(tx: Tx, where: { sessionIds: string[] }, reason: string): Promise<void> {
    if (where.sessionIds.length === 0) return;
    await tx.session.updateMany({
      where: { id: { in: where.sessionIds }, revokedAt: null },
      data: { revokedAt: this.clock.now(), revokeReason: reason },
    });
  }

  async denylist(sessionIds: string[]): Promise<void> {
    if (sessionIds.length === 0) return;
    const ttl = this.tokens.accessTokenTtlSeconds + 30;
    const pipeline = this.redis.pipeline();
    for (const sid of sessionIds) pipeline.set(revokedSessionKey(sid), '1', 'EX', ttl);
    await pipeline.exec();
  }

  async activeSessionIds(userId: string, exceptSessionId?: string): Promise<string[]> {
    const rows = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  private async handleReuse(sessionId: string, userId: string, client: ClientInfo): Promise<void> {
    await this.prisma.inTransaction(async (tx) => {
      await this.revoke(tx, { sessionIds: [sessionId] }, 'REUSE_DETECTED');
      await tx.riskEvent.create({
        data: {
          type: 'REFRESH_TOKEN_REUSE',
          severity: 'HIGH',
          subjectUserId: userId,
          details: { sessionId, ip: client.ip },
        },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: userId,
        action: 'auth.refresh_token_reuse',
        resourceType: 'session',
        resourceId: sessionId,
        outcome: 'DENIED',
        requestId: client.requestId,
        ipAddress: client.ip,
        userAgent: client.userAgent,
      });
      await this.outbox.add(tx, {
        aggregateType: 'user',
        aggregateId: userId,
        eventType: 'security.alert',
        payload: { userId, template: 'SECURITY_SESSION_REUSE' },
      });
    });
    await this.denylist([sessionId]);
  }
}
