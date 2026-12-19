import { CanActivate, ExecutionContext, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import Redis from 'ioredis';
import type { AppConfig } from '../../config/config.schema';
import { AppConfigService } from '../../config/config.service';
import { AppError } from '../errors/app-error';
import { PhoneNumber } from '../phone/phone-number';
import { REDIS_CACHE } from '../redis/redis.module';
import { sha256Hex } from '../security/crypto';
import type { Principal } from '../../modules/auth/domain/principal';

export type RateLimitKey = 'ip' | 'user' | `body:${string}`;

export interface RateLimitRule {
  /** Stable rule name, part of the Redis key. */
  name: string;
  limit: number;
  windowSeconds: number;
  by: RateLimitKey;
  /** Numeric setting that overrides `limit` when the deployment sizes it (e.g. provider volume). */
  limitSetting?: NumericSetting;
}

type NumericSetting = { [K in keyof AppConfig]: AppConfig[K] extends number ? K : never }[keyof AppConfig];

const RATE_LIMIT_RULES = 'rateLimitRules';
const SKIP_DEFAULT = 'rateLimitSkipDefault';

/** Adds route-specific limits on top of the defaults. */
export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_RULES, rules);
/** Webhooks and health checks use their own limits. */
export const SkipDefaultRateLimit = () => SetMetadata(SKIP_DEFAULT, true);

const DEFAULT_RULES: RateLimitRule[] = [
  { name: 'default-user', limit: 120, windowSeconds: 60, by: 'user' },
  { name: 'default-ip', limit: 300, windowSeconds: 60, by: 'ip' },
];

// Fixed-window counter; atomic INCR + EXPIRE on first hit. Returns [count, ttl].
const LUA = `
local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {c, redis.call('TTL', KEYS[1])}
`;

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request & { principal?: Principal }>();
    const handlers = [context.getHandler(), context.getClass()];
    const routeRules = this.reflector.getAllAndOverride<RateLimitRule[]>(RATE_LIMIT_RULES, handlers) ?? [];
    const skipDefault = this.reflector.getAllAndOverride<boolean>(SKIP_DEFAULT, handlers) ?? false;
    const rules = skipDefault ? routeRules : [...DEFAULT_RULES, ...routeRules];

    for (const rule of rules) {
      const subject = this.subject(rule.by, req);
      if (subject === null) continue;
      const key = `rl:${rule.name}:${sha256Hex(subject).slice(0, 32)}`;
      const [count, ttl] = (await this.redis.eval(LUA, 1, key, String(rule.windowSeconds))) as [
        number,
        number,
      ];
      const limit = rule.limitSetting ? this.config.get(rule.limitSetting) : rule.limit;
      if (count > limit) {
        throw new AppError('RATE_LIMITED', undefined, { retryAfterSeconds: Math.max(ttl, 1) });
      }
    }
    return true;
  }

  private subject(by: RateLimitKey, req: Request & { principal?: Principal }): string | null {
    if (by === 'ip') return req.ip ?? 'unknown';
    if (by === 'user') return req.principal ? `u:${req.principal.userId}` : null;
    const field = by.slice('body:'.length);
    const raw = (req.body as Record<string, unknown> | undefined)?.[field];
    if (typeof raw !== 'string' || raw.length === 0) return null;
    if (field === 'phone') {
      try {
        return `phone:${PhoneNumber.parse(raw).e164}`;
      } catch {
        return `phone-raw:${raw.slice(0, 32)}`;
      }
    }
    return `${field}:${raw.slice(0, 128)}`;
  }
}
