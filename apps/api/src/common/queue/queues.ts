import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { DynamicModule, Module } from '@nestjs/common';
import { AppConfig } from '../../config/config.schema';
import { AppConfigService } from '../../config/config.service';
import { PrismaService } from '../persistence/prisma.service';
import { FieldCipher } from '../security/field-cipher';
import {
  DbQueue,
  DEFAULT_ATTEMPTS,
  DEFAULT_BACKOFF,
  JobSignal,
  ScheduleRegistry,
} from './serverless/db-queue';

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

/**
 * Queues for the chosen deploy target: BullMQ on Redis (`container`, run by the worker process),
 * or Postgres-backed DbQueues (`vercel`, run by ServerlessJobRunner). Both are injected with
 * @InjectQueue(name), so producers and processors are the same code either way.
 */
@Module({})
export class QueueModule {
  static forRoot(config: AppConfig): DynamicModule {
    if (config.DEPLOY_TARGET === 'vercel') {
      const queues = ALL_QUEUES.map((name) => ({
        provide: getQueueToken(name),
        inject: [PrismaService, FieldCipher, ScheduleRegistry, JobSignal],
        useFactory: (
          prisma: PrismaService,
          cipher: FieldCipher,
          schedules: ScheduleRegistry,
          signal: JobSignal,
        ) => new DbQueue(name, prisma, cipher, schedules, signal),
      }));
      return {
        module: QueueModule,
        global: true,
        providers: [
          { provide: ScheduleRegistry, useValue: new ScheduleRegistry() },
          { provide: JobSignal, useValue: new JobSignal() },
          ...queues,
        ],
        exports: [ScheduleRegistry, JobSignal, ...queues.map((q) => q.provide)],
      };
    }
    return {
      module: QueueModule,
      global: true,
      imports: [
        BullModule.forRootAsync({
          inject: [AppConfigService],
          useFactory: (cfg: AppConfigService) => {
            const raw = cfg.get('REDIS_QUEUE_URL');
            if (!raw) throw new Error('REDIS_QUEUE_URL is required when DEPLOY_TARGET=container');
            const url = new URL(raw);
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
                attempts: DEFAULT_ATTEMPTS,
                backoff: DEFAULT_BACKOFF,
                removeOnComplete: { age: 3600, count: 1000 },
                removeOnFail: { age: 7 * 24 * 3600 },
              },
            };
          },
        }),
        BullModule.registerQueue(...ALL_QUEUES.map((name) => ({ name }))),
      ],
      exports: [BullModule],
    };
  }
}
