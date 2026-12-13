import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CACHE } from '../../../common/redis/redis.module';

const hourKey = (d: Date) => `ops:sms:${d.toISOString().slice(0, 13)}`;

/** Counts SMS sent per UTC hour so the operations monitor can alarm on SMS pumping (docs/14 §2). */
@Injectable()
export class SmsMeter {
  constructor(@Inject(REDIS_CACHE) private readonly redis: Redis) {}

  async count(now = new Date()): Promise<void> {
    const key = hourKey(now);
    await this.redis
      .multi()
      .incr(key)
      .expire(key, 3 * 3600)
      .exec();
  }

  async lastHour(now = new Date()): Promise<number> {
    const v = await this.redis.get(hourKey(now));
    return Number(v ?? 0);
  }
}
