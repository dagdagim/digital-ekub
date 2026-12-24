import { configSchema } from './config.schema';
import { loadConfig, withVercelAliases } from './config.service';
import { ProviderRegistry } from '../modules/payments/infrastructure/providers/provider.registry';
import type { SandboxPaymentAdapter } from '../modules/payments/infrastructure/providers/sandbox.adapter';
import type { AppConfigService } from './config.service';
import type { PrismaService } from '../common/persistence/prisma.service';

/** SEC-08: unsafe configurations refuse to boot (loadConfig throws before Nest starts). */
const base = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://ekub:ekub@localhost:5432/ekub',
  REDIS_QUEUE_URL: 'redis://localhost:6379/0',
  REDIS_CACHE_URL: 'redis://localhost:6379/1',
  STORAGE_DRIVER: 'memory',
};

const issuePaths = (env: Record<string, string>) => {
  const r = configSchema.safeParse(env);
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

describe('config parsing', () => {
  it('defaults go through their transforms (lists and flags are typed values, not strings)', () => {
    const r = configSchema.parse(base);
    expect(r.PHONE_ALLOWED_PREFIXES).toEqual(['9', '7']);
    expect(r.CORS_ORIGINS).toEqual([]);
    expect(r.CUSTODY_ENABLED).toBe(false);
    expect(r.EKUB_MIN_CONTRIBUTION).toBe('10.00');
  });

  it('given values are parsed the same way', () => {
    const r = configSchema.parse({
      ...base,
      PHONE_ALLOWED_PREFIXES: ' 9 ,',
      S3_FORCE_PATH_STYLE: 'true',
      PORT: '8080',
    });
    expect(r.PHONE_ALLOWED_PREFIXES).toEqual(['9']);
    expect(r.S3_FORCE_PATH_STYLE).toBe(true);
    expect(r.PORT).toBe(8080);
  });
});

describe('SEC-08 boot guards', () => {
  it('the baseline test configuration is valid', () => {
    expect(issuePaths(base)).toEqual([]);
  });

  it('production with the sandbox provider is refused', () => {
    expect(issuePaths({ ...base, NODE_ENV: 'production', SANDBOX_PROVIDER_ENABLED: 'true' })).toContain(
      'SANDBOX_PROVIDER_ENABLED',
    );
    expect(
      issuePaths({ ...base, NODE_ENV: 'production', PAYMENT_PROVIDERS_ENABLED: 'TELEBIRR,SANDBOX' }),
    ).toContain('SANDBOX_PROVIDER_ENABLED');
    expect(() => loadConfig({ ...base, NODE_ENV: 'production', SANDBOX_PROVIDER_ENABLED: 'true' })).toThrow(
      /sandbox payment provider is forbidden in production/,
    );
  });

  it('custody without a recorded authorisation reference is refused', () => {
    expect(issuePaths({ ...base, CUSTODY_ENABLED: 'true' })).toContain('CUSTODY_AUTHORISATION_REF');
    expect(() => loadConfig({ ...base, CUSTODY_ENABLED: 'true' })).toThrow(/legal authorisation reference/);
    expect(
      issuePaths({ ...base, CUSTODY_ENABLED: 'true', CUSTODY_AUTHORISATION_REF: 'NBE-2026-001' }),
    ).toEqual([]);
  });

  it('the provider registry refuses to start with the sandbox registered in production', () => {
    const values: Record<string, unknown> = {
      NODE_ENV: 'production',
      SANDBOX_PROVIDER_ENABLED: true,
      PAYMENT_PROVIDERS_ENABLED: [],
    };
    const config = { get: (k: string) => values[k] } as unknown as AppConfigService;
    const registry = new ProviderRegistry({} as PrismaService, config, {
      code: 'SANDBOX',
    } as unknown as SandboxPaymentAdapter);
    expect(() => registry.onModuleInit()).toThrow(/Refusing to start/);
  });
});

describe('Vercel marketplace variable names', () => {
  it('uses REDIS_URL or KV_URL for the cache only on Vercel and only when REDIS_CACHE_URL is unset', () => {
    const v = { DEPLOY_TARGET: 'vercel', REDIS_URL: 'rediss://a.upstash.io:6379' };
    expect(withVercelAliases(v).REDIS_CACHE_URL).toBe('rediss://a.upstash.io:6379');
    expect(withVercelAliases({ DEPLOY_TARGET: 'vercel', KV_URL: 'rediss://b' }).REDIS_CACHE_URL).toBe(
      'rediss://b',
    );
    expect(withVercelAliases({ ...v, REDIS_CACHE_URL: 'rediss://own' }).REDIS_CACHE_URL).toBe('rediss://own');
    expect(withVercelAliases({ REDIS_URL: 'redis://x' }).REDIS_CACHE_URL).toBeUndefined();
  });
});
