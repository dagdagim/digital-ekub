import { Global, Inject, Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../../config/config.service';

export const REDIS_CACHE = Symbol('REDIS_CACHE');

@Injectable()
class RedisLifecycle implements OnModuleDestroy {
  constructor(@Inject(REDIS_CACHE) private readonly redis: Redis) {}
  async onModuleDestroy(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}

/** Cache / rate-limit / denylist Redis. Queues use a separate connection (QueueModule). */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CACHE,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        new Redis(config.get('REDIS_CACHE_URL'), { maxRetriesPerRequest: 2, enableReadyCheck: true }),
    },
    RedisLifecycle,
  ],
  exports: [REDIS_CACHE],
})
export class RedisModule {}
