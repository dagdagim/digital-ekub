import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { AppConfigService } from '../../../config/config.service';

export interface PushMessage {
  token: string;
  title: string;
  body: string;
  /** Identifiers only (notification id, template key); never PII. */
  data: Record<string, string>;
}

export type PushResult = { ok: true; messageId: string } | { ok: false; reason: 'UNREGISTERED' };

/** Port for push delivery: FCM in staging/production, the Redis sink locally and in tests. */
export abstract class PushSender {
  abstract send(message: PushMessage): Promise<PushResult>;
}

export const pushSinkKey = (token: string) => `dev:push:${token}`;

/** Development/test sink. Tokens starting with "unregistered-" behave like an uninstalled app. */
@Injectable()
export class SinkPushSender extends PushSender {
  constructor(@Inject(REDIS_CACHE) private readonly redis: Redis) {
    super();
  }

  async send(message: PushMessage): Promise<PushResult> {
    if (message.token.startsWith('unregistered-')) return { ok: false, reason: 'UNREGISTERED' };
    const key = pushSinkKey(message.token);
    await this.redis
      .multi()
      .lpush(key, JSON.stringify({ ...message, at: new Date().toISOString() }))
      .ltrim(key, 0, 49)
      .expire(key, 3600)
      .exec();
    return { ok: true, messageId: `sink-push-${Date.now()}` };
  }
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';

/**
 * Firebase Cloud Messaging HTTP v1. Authenticates with a service account (RS256 JWT exchanged
 * for an OAuth access token, cached until shortly before expiry). The service account JSON is a
 * mounted secret file, never an environment variable.
 */
@Injectable()
export class FcmPushSender extends PushSender {
  private readonly logger = new Logger('FcmPush');
  private cached: { token: string; expiresAt: number } | null = null;
  private account: ServiceAccount | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    super();
  }

  async send(message: PushMessage): Promise<PushResult> {
    const accessToken = await this.accessToken();
    const project = this.config.get('FCM_PROJECT_ID');
    const res = await this.fetchImpl(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: message.token,
          notification: { title: message.title, body: message.body },
          data: message.data,
          android: { priority: 'HIGH' },
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const body = (await res.json()) as { name?: string };
      return { ok: true, messageId: body.name ?? 'fcm' };
    }
    const text = await res.text();
    // 404 NOT_FOUND / UNREGISTERED: the app was uninstalled or the token rotated.
    if (res.status === 404 || text.includes('UNREGISTERED')) return { ok: false, reason: 'UNREGISTERED' };
    if (res.status === 401) this.cached = null;
    this.logger.warn({ status: res.status }, 'fcm send failed');
    throw new Error(`FCM_HTTP_${res.status}`);
  }

  private async accessToken(): Promise<string> {
    if (this.cached && this.cached.expiresAt > Date.now() + 60_000) return this.cached.token;
    const sa = this.serviceAccount();
    const now = Math.floor(Date.now() / 1000);
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({
      iss: sa.client_email,
      scope: FCM_SCOPE,
      aud: sa.token_uri ?? DEFAULT_TOKEN_URI,
      iat: now,
      exp: now + 3600,
    })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
    const res = await this.fetchImpl(sa.token_uri ?? DEFAULT_TOKEN_URI, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature}`,
      }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`FCM_AUTH_HTTP_${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    this.cached = { token: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
    return body.access_token;
  }

  private serviceAccount(): ServiceAccount {
    if (this.account) return this.account;
    const file = this.config.get('FCM_SERVICE_ACCOUNT_FILE');
    const path = isAbsolute(file) ? file : join(this.config.get('SECRETS_DIR'), file);
    this.account = JSON.parse(readFileSync(path, 'utf8')) as ServiceAccount;
    return this.account;
  }
}
