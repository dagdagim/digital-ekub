import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type Redis from 'ioredis';
import type { AppConfigService } from '../../config/config.service';
import { RateLimitGuard, type RateLimitRule } from './rate-limit';

function guardWith(rules: RateLimitRule[], settings: Record<string, number> = {}) {
  const counts = new Map<string, number>();
  const redis = {
    eval: async (_lua: string, _n: number, key: string) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return [counts.get(key), 60];
    },
  } as unknown as Redis;
  const reflector = {
    getAllAndOverride: (key: string) => (key === 'rateLimitRules' ? rules : true),
  } as unknown as Reflector;
  const config = { get: (k: string) => settings[k] } as unknown as AppConfigService;
  const guard = new RateLimitGuard(reflector, redis, config);
  const context = {
    getType: () => 'http',
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => ({ ip: '10.0.0.1', body: {} }) }),
  } as unknown as ExecutionContext;
  return async (times: number) => {
    let allowed = 0;
    for (let i = 0; i < times; i++) {
      try {
        await guard.canActivate(context);
        allowed++;
      } catch {
        // limited
      }
    }
    return allowed;
  };
}

describe('RateLimitGuard', () => {
  const rule: RateLimitRule = { name: 'payment-webhook', limit: 3, windowSeconds: 60, by: 'ip' };

  it('applies the limit written on the route', async () => {
    expect(await guardWith([rule])(10)).toBe(3);
  });

  it('uses the deployment setting when the rule names one', async () => {
    const sized = { ...rule, limitSetting: 'WEBHOOK_RATE_LIMIT_PER_MINUTE' as const };
    expect(await guardWith([sized], { WEBHOOK_RATE_LIMIT_PER_MINUTE: 7 })(10)).toBe(7);
  });
});
