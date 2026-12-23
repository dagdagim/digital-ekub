import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import Redis from 'ioredis';
import { AppConfigService } from '../../../config/config.service';
import { AppError } from '../../../common/errors/app-error';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { addSeconds, Clock } from '../../../common/time/clock';
import { PermissionService } from '../../access-control/application/permission.service';
import { PERMISSIONS } from '../../access-control/domain/catalog';
import { AuditService } from '../../audit/audit.service';
import { TokenService } from '../application/token.service';
import type { Principal } from '../domain/principal';
import {
  IS_ADMIN_API,
  IS_AUTHENTICATED_ONLY,
  IS_PUBLIC,
  PROXY_ALLOWED,
  REQUIRED_PERMISSIONS,
  REQUIRES_STEP_UP,
} from './decorators';

type AuthedRequest = Request & { principal?: Principal; id?: unknown };

export const revokedSessionKey = (sid: string) => `sess:revoked:${sid}`;

const STEP_UP_PERMISSIONS: ReadonlySet<string> = new Set(
  PERMISSIONS.filter((p) => 'requiresStepUp' in p && p.requiresStepUp).map((p) => p.key),
);

/**
 * Authenticates every non-public route. Default deny: a route without an
 * explicit access decision (@Public, @Authenticated, @RequirePermission) is rejected.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const handlers = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, handlers)) return true;

    const declared =
      this.reflector.getAllAndOverride<boolean>(IS_AUTHENTICATED_ONLY, handlers) ||
      (this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, handlers)?.length ?? 0) > 0;
    if (!declared) throw new AppError('FORBIDDEN', 'Route has no access policy');

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length > 4096) {
      throw new AppError('UNAUTHENTICATED');
    }
    const principal = await this.tokens.verify(header.slice(7));

    const adminRoute = this.reflector.getAllAndOverride<boolean>(IS_ADMIN_API, handlers) ?? false;
    if (adminRoute !== (principal.audience === 'ADMIN')) throw new AppError('UNAUTHENTICATED');
    if (adminRoute && principal.kind !== 'STAFF') throw new AppError('UNAUTHENTICATED');
    if (!adminRoute && principal.kind !== 'CUSTOMER') throw new AppError('UNAUTHENTICATED');

    if (await this.redis.exists(revokedSessionKey(principal.sessionId)))
      throw new AppError('SESSION_REVOKED');

    const onBehalfOf = req.headers['x-on-behalf-of'];
    req.principal =
      onBehalfOf === undefined
        ? principal
        : await this.actAs(
            principal,
            onBehalfOf,
            this.reflector.getAllAndOverride<boolean>(PROXY_ALLOWED, handlers),
            req,
          );
    return true;
  }

  /**
   * A relative acting for a member: only on routes marked ProxyAllowed, only with an ACTIVE
   * relationship (checked on every request, so a revocation applies at once). The request then
   * runs as the member, and both people are written to the audit log.
   */
  private async actAs(
    proxy: Principal,
    header: string | string[],
    allowed: boolean | undefined,
    req: AuthedRequest,
  ): Promise<Principal> {
    if (proxy.kind !== 'CUSTOMER' || typeof header !== 'string' || !/^[0-9a-f-]{36}$/i.test(header)) {
      throw new AppError('PROXY_NOT_ALLOWED');
    }
    if (!allowed) throw new AppError('PROXY_NOT_ALLOWED');
    const relationship = await this.prisma.proxyRelationship.findFirst({
      where: { proxyUserId: proxy.userId, memberUserId: header, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!relationship) throw new AppError('PROXY_NOT_ALLOWED');
    const route = (req.route as { path?: string } | undefined)?.path ?? req.path;
    await this.audit.recordStandalone({
      actorType: 'CUSTOMER',
      actorId: proxy.userId,
      action: 'proxy.acted',
      resourceType: 'user',
      resourceId: header,
      outcome: 'SUCCESS',
      changes: { relationshipId: relationship.id, request: `${req.method} ${route}` },
      requestId: typeof req.id === 'string' ? req.id : null,
    });
    return {
      ...proxy,
      userId: header,
      onBehalf: { proxyUserId: proxy.userId, relationshipId: relationship.id },
    };
  }
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: PermissionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    if (!req.principal) throw new AppError('UNAUTHENTICATED');
    const granted = await this.permissions.permissionsOf(req.principal.userId);
    if (!required.every((p) => granted.has(p))) throw new AppError('FORBIDDEN');
    return true;
  }
}

/** Requires the session to have confirmed PIN/TOTP within STEP_UP_TTL_SECONDS. */
@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const handlers = [context.getHandler(), context.getClass()];
    const explicit = this.reflector.getAllAndOverride<boolean>(REQUIRES_STEP_UP, handlers) ?? false;
    const perms = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, handlers) ?? [];
    if (!explicit && !perms.some((p) => STEP_UP_PERMISSIONS.has(p))) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    if (!req.principal) throw new AppError('UNAUTHENTICATED');
    const session = await this.prisma.session.findUnique({
      where: { id: req.principal.sessionId },
      select: { stepUpAt: true },
    });
    const ttl = this.config.get('STEP_UP_TTL_SECONDS');
    if (!session?.stepUpAt || addSeconds(session.stepUpAt, ttl) < this.clock.now()) {
      throw new AppError('STEP_UP_REQUIRED');
    }
    return true;
  }
}
