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
import { TokenService } from '../application/token.service';
import type { Principal } from '../domain/principal';
import {
  IS_ADMIN_API,
  IS_AUTHENTICATED_ONLY,
  IS_PUBLIC,
  REQUIRED_PERMISSIONS,
  REQUIRES_STEP_UP,
} from './decorators';

type AuthedRequest = Request & { principal?: Principal };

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

    req.principal = principal;
    return true;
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
