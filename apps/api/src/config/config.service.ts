import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { AppConfig, configSchema } from './config.schema';

export class ConfigValidationError extends Error {}

/**
 * On Vercel the marketplace integrations name their variables themselves: Upstash Redis sets
 * REDIS_URL (older stores KV_URL). Accept those when REDIS_CACHE_URL is not set, so nobody has to
 * copy a secret from one variable into another.
 */
export function withVercelAliases(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  if (env.DEPLOY_TARGET !== 'vercel' || env.REDIS_CACHE_URL) return env;
  const redis = env.REDIS_URL || env.KV_URL;
  return redis ? { ...env, REDIS_CACHE_URL: redis } : env;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = configSchema.safeParse(withVercelAliases(env));
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new ConfigValidationError(`Invalid configuration:\n${details}`);
  }
  return parsed.data;
}

/** Immutable, validated configuration plus secret resolution. */
@Injectable()
export class AppConfigService {
  constructor(readonly values: AppConfig) {}

  get<K extends keyof AppConfig>(key: K): AppConfig[K] {
    return this.values[key];
  }

  get isProduction(): boolean {
    return this.values.NODE_ENV === 'production';
  }

  get jwtPrivateKeyPem(): string {
    // Environment variables may carry a PEM with escaped newlines ("\\n").
    const inline = this.values.JWT_PRIVATE_KEY_PEM?.replace(/\\n/g, '\n');
    return inline ?? this.readSecret(this.values.JWT_PRIVATE_KEY_FILE);
  }

  get smsGatewayApiKey(): string {
    return (this.values.SMS_GATEWAY_API_KEY ?? this.readSecret(this.values.SMS_GATEWAY_API_KEY_FILE)).trim();
  }

  get fcmServiceAccountJson(): string {
    return this.values.FCM_SERVICE_ACCOUNT_JSON ?? this.readSecret(this.values.FCM_SERVICE_ACCOUNT_FILE);
  }

  get hmacPepper(): string {
    const pepper = this.values.HMAC_PEPPER ?? this.readSecret(this.values.HMAC_PEPPER_FILE).trim();
    if (pepper.length < 32) throw new ConfigValidationError('HMAC pepper must be at least 32 characters');
    return pepper;
  }

  get fieldEncryptionKey(): Buffer {
    const raw =
      this.values.FIELD_ENCRYPTION_KEY ?? this.readSecret(this.values.FIELD_ENCRYPTION_KEY_FILE).trim();
    const key = Buffer.from(raw, 'base64');
    if (key.length !== 32) throw new ConfigValidationError('Field encryption key must be 32 bytes (base64)');
    return key;
  }

  private readSecret(file: string): string {
    const path = isAbsolute(file) ? file : join(this.values.SECRETS_DIR, file);
    try {
      return readFileSync(path, 'utf8');
    } catch {
      throw new ConfigValidationError(
        `Secret file not readable: ${path} (run "pnpm --filter @digital-ekub/api keys:generate" locally)`,
      );
    }
  }
}
