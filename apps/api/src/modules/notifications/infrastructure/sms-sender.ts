import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { maskPhone } from '../../../common/phone/phone-number';
import { REDIS_CACHE } from '../../../common/redis/redis.module';
import { AppConfigService } from '../../../config/config.service';

export interface SmsMessage {
  to: string; // E.164
  body: string;
}

/** Port implemented by the HTTP aggregator adapter and the development sink. */
export abstract class SmsSender {
  abstract send(message: SmsMessage): Promise<{ providerMessageId: string }>;
}

export const smsSinkKey = (e164: string) => `dev:sms:${e164}`;

/**
 * Development/test sink: stores messages in Redis so developers and tests can read them.
 * Config validation forbids this adapter in production. Message bodies are never logged.
 */
@Injectable()
export class SinkSmsSender extends SmsSender {
  private readonly logger = new Logger('SmsSink');

  constructor(@Inject(REDIS_CACHE) private readonly redis: Redis) {
    super();
  }

  async send(message: SmsMessage): Promise<{ providerMessageId: string }> {
    const key = smsSinkKey(message.to);
    await this.redis
      .multi()
      .lpush(key, JSON.stringify({ ...message, at: new Date().toISOString() }))
      .ltrim(key, 0, 19)
      .expire(key, 3600)
      .exec();
    this.logger.log({ to: maskPhone(message.to), length: message.body.length }, 'sms stored in sink');
    return { providerMessageId: `sink-${Date.now()}` };
  }
}

/**
 * Generic HTTP SMS aggregator (local bulk-SMS gateways expose this shape): POST JSON
 * { from, to, text } with a bearer API key, answer { messageId }. The key is a mounted secret file.
 * Message bodies are never logged.
 */
@Injectable()
export class HttpSmsSender extends SmsSender {
  private readonly logger = new Logger('HttpSms');
  private apiKey: string | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    super();
  }

  async send(message: SmsMessage): Promise<{ providerMessageId: string }> {
    const res = await this.fetchImpl(this.config.get('SMS_GATEWAY_URL')!, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.key()}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: this.config.get('SMS_SENDER_ID'), to: message.to, text: message.body }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      this.logger.warn({ to: maskPhone(message.to), status: res.status }, 'sms gateway refused');
      throw new Error(`SMS_GATEWAY_HTTP_${res.status}`);
    }
    const body = (await res.json()) as { messageId?: string; id?: string };
    return { providerMessageId: body.messageId ?? body.id ?? 'unknown' };
  }

  private key(): string {
    if (this.apiKey) return this.apiKey;
    const file = this.config.get('SMS_GATEWAY_API_KEY_FILE');
    const path = isAbsolute(file) ? file : join(this.config.get('SECRETS_DIR'), file);
    this.apiKey = readFileSync(path, 'utf8').trim();
    return this.apiKey;
  }
}
