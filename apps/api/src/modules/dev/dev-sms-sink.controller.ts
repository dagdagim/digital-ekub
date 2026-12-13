import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import Redis from 'ioredis';
import { PhoneNumber } from '../../common/phone/phone-number';
import { REDIS_CACHE } from '../../common/redis/redis.module';
import { Public } from '../auth/api/decorators';
import { smsSinkKey } from '../notifications/infrastructure/sms-sender';

/**
 * Local development only: read messages captured by the SMS sink.
 * Registered only when NODE_ENV is development and SMS_PROVIDER=sink (see AppModule).
 */
@ApiExcludeController()
@Controller('dev/sms-sink')
export class DevSmsSinkController {
  constructor(@Inject(REDIS_CACHE) private readonly redis: Redis) {}

  @Get()
  @Public()
  async list(@Query('phone') phone: string): Promise<{ data: unknown[] }> {
    const e164 = PhoneNumber.parse(phone).e164;
    const raw = await this.redis.lrange(smsSinkKey(e164), 0, 19);
    return { data: raw.map((r) => JSON.parse(r) as unknown) };
  }
}
