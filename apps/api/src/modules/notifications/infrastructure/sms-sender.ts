import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { maskPhone } from '../../../common/phone/phone-number';
import { REDIS_CACHE } from '../../../common/redis/redis.module';

export interface SmsMessage {
  to: string; // E.164
  body: string;
}

/** Port implemented by real SMS gateway adapters (Phase 5) and the development sink. */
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
