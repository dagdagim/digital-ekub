import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { AppConfigService } from '../../config/config.service';

export type Tx = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  constructor(config: AppConfigService) {
    super({ datasourceUrl: config.get('DATABASE_URL'), log: ['warn', 'error'] });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /** Last in the shutdown sequence: workers and requests have stopped using the pool. */
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Runs `fn` in one database transaction. Business state, audit records and
   * outbox events written through `tx` commit or roll back together.
   */
  inTransaction<T>(
    fn: (tx: Tx) => Promise<T>,
    options: { isolationLevel?: Prisma.TransactionIsolationLevel; timeoutMs?: number } = {},
  ): Promise<T> {
    return this.$transaction(fn, {
      isolationLevel: options.isolationLevel ?? Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: options.timeoutMs ?? 10_000,
      maxWait: 5_000,
    });
  }
}
