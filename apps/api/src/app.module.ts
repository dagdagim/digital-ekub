import { DynamicModule, Module, Type } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import type { DestinationStream } from 'pino';
import { CommonModule } from './common/common.module';
import { ProblemDetailsFilter } from './common/errors/problem-details.filter';
import { IdempotencyInterceptor } from './common/idempotency/idempotency.interceptor';
import { buildLoggerParams } from './common/logging/logger.config';
import { QueueModule } from './common/queue/queues';
import { ServerlessJobsModule } from './common/queue/serverless/serverless-jobs.module';
import { RedisModule } from './common/redis/redis.module';
import { createValidationPipe } from './common/validation/validation.pipe';
import { AppConfigModule } from './config/config.module';
import { AppConfig } from './config/config.schema';
import { loadConfig } from './config/config.service';
import { AccessControlModule } from './modules/access-control/access-control.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { CertificatesModule } from './modules/certificates/certificates.module';
import { ProxiesModule } from './modules/proxies/proxies.module';
import { DevSmsSinkController } from './modules/dev/dev-sms-sink.controller';
import { HealthController } from './modules/health/health.controller';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { FilesModule } from './modules/files/files.module';
import { EkubModule } from './modules/ekub/ekub.module';
import { KycModule } from './modules/kyc/kyc.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ContributionsModule } from './modules/contributions/contributions.module';
import { PayoutsModule } from './modules/payouts/payouts.module';
import { FinanceModule } from './modules/finance/finance.module';
import { OperationsModule } from './modules/operations/operations.module';
import { AdministrationModule } from './modules/administration/administration.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { RiskModule } from './modules/risk/risk.module';
import { CollectionsModule } from './modules/collections/collections.module';
import { UsersModule } from './modules/users/users.module';
import { WorkerConsumersModule } from './worker.module';

export interface AppModuleOptions {
  config?: AppConfig;
  /** Test-only: capture logs. */
  logStream?: DestinationStream;
  /** Test-only: run queue consumers in-process (container deploys run them in the worker). */
  extraImports?: Array<Type | DynamicModule>;
}

import { TelegramModule } from './modules/telegram/telegram.module';

@Module({})
export class AppModule {
  static forRoot(opts: AppModuleOptions = {}): DynamicModule {
    const config = opts.config ?? loadConfig();
    const admin = config.ADMIN_ROUTES_ENABLED;
    const devSink =
      config.NODE_ENV !== 'production' && config.NODE_ENV !== 'staging' && config.SMS_PROVIDER === 'sink';
    return {
      module: AppModule,
      imports: [
        AppConfigModule.forRoot(config),
        LoggerModule.forRoot(buildLoggerParams(config, { stream: opts.logStream })),
        CommonModule,
        RedisModule,
        QueueModule.forRoot(config),
        AuditModule.register({ admin }),
        AccessControlModule,
        NotificationsModule,
        AuthModule.register({ admin }),
        FilesModule,
        UsersModule,
        CertificatesModule,
        ProxiesModule.register({ admin }),
        KycModule.register({ admin }),
        EkubModule.register({ admin }),
        LedgerModule.register({ admin }),
        PaymentsModule.register({ admin }),
        ContributionsModule.register({ admin }),
        PayoutsModule.register({ admin }),
        FinanceModule.register({ admin }),
        OperationsModule.register({ admin }),
        AdministrationModule.register({ admin }),
        DisputesModule.register({ admin }),
        RiskModule.register({ admin }),
        CollectionsModule.register({ admin }),
        TelegramModule,
        // Vercel has no long-running worker: the job processors run inside the API functions.
        ...(config.DEPLOY_TARGET === 'vercel'
          ? [WorkerConsumersModule.register(), ServerlessJobsModule]
          : []),
        ...(opts.extraImports ?? []),
      ],
      controllers: [HealthController, ...(devSink ? [DevSmsSinkController] : [])],
      providers: [
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
        { provide: APP_PIPE, useFactory: createValidationPipe },
        { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
      ],
    };
  }
}
