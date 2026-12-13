import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '../../config/config.service';

/** Queue names — see docs/12-background-jobs-and-notifications.md. */
export const Queues = {
  NOTIFICATIONS_CRITICAL: 'notifications-critical',
  NOTIFICATIONS: 'notifications',
  OUTBOX: 'outbox',
  MAINTENANCE: 'maintenance',
  FILES: 'files',
  ROUNDS: 'rounds',
  PAYMENTS: 'payments',
  CONTRIBUTIONS: 'contributions',
  PAYOUTS: 'payouts',
  RECONCILIATION: 'reconciliation',
  LEDGER_INTEGRITY: 'ledger-integrity',
  NOTIFICATION_DELIVERY: 'notification-delivery',
  OPS: 'ops',
  REPORTS: 'reports',
} as const;

export const ALL_QUEUES = Object.values(Queues);

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => {
        const url = new URL(config.get('REDIS_QUEUE_URL'));
        return {
          connection: {
            host: url.hostname,
            port: Number(url.port || 6379),
            username: url.username || undefined,
            password: url.password ? decodeURIComponent(url.password) : undefined,
            db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0,
            tls: url.protocol === 'rediss:' ? {} : undefined,
          },
          defaultJobOptions: {
            attempts: 5,
            backoff: { type: 'exponential', delay: 5_000 },
            removeOnComplete: { age: 3600, count: 1000 },
            removeOnFail: { age: 7 * 24 * 3600 },
          },
        };
      },
    }),
    BullModule.registerQueue(...ALL_QUEUES.map((name) => ({ name }))),
  ],
  exports: [BullModule],
})
export class QueueModule {}
