import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import Redis from 'ioredis';
import { PrismaService } from '../../common/persistence/prisma.service';
import { SkipDefaultRateLimit } from '../../common/rate-limit/rate-limit';
import { REDIS_CACHE } from '../../common/redis/redis.module';
import { Public } from '../auth/api/decorators';

/** Liveness/readiness for Kubernetes. Served outside /api/v1 and not exposed by the public ingress. */
@ApiExcludeController()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
  ) {}

  @Get('live')
  @Public()
  @SkipDefaultRateLimit()
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @Public()
  @SkipDefaultRateLimit()
  async ready(): Promise<{ status: 'ok'; checks: Record<string, 'up'> }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      await this.redis.ping();
    } catch {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok', checks: { database: 'up', redis: 'up' } };
  }
}
