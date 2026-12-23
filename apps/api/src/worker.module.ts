import { DynamicModule, Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { CommonModule } from './common/common.module';
import { buildLoggerParams } from './common/logging/logger.config';
import { OutboxRelayProcessor } from './common/outbox/outbox-relay.processor';
import { QueueModule } from './common/queue/queues';
import { RedisModule } from './common/redis/redis.module';
import { AppConfigModule } from './config/config.module';
import { AppConfig } from './config/config.schema';
import { loadConfig } from './config/config.service';
import { AccessControlModule } from './modules/access-control/access-control.module';
import { AuditModule } from './modules/audit/audit.module';
import { EkubModule, EkubWorkerModule } from './modules/ekub/ekub.module';
import { LedgerModule, LedgerWorkerModule } from './modules/ledger/ledger.module';
import { PaymentsModule, PaymentsWorkerModule } from './modules/payments/payments.module';
import { ContributionsModule, ContributionsWorkerModule } from './modules/contributions/contributions.module';
import { PayoutsModule, PayoutsWorkerModule } from './modules/payouts/payouts.module';
import { FinanceModule, FinanceWorkerModule } from './modules/finance/finance.module';
import { OperationsModule, OperationsWorkerModule } from './modules/operations/operations.module';
import {
  AdministrationModule,
  AdministrationWorkerModule,
} from './modules/administration/administration.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { RiskModule } from './modules/risk/risk.module';
import { CollectionsModule } from './modules/collections/collections.module';
import { FilesModule, FilesWorkerModule } from './modules/files/files.module';
import { NotificationsWorkerModule } from './modules/notifications/notifications.module';
import { UsersCoreModule } from './modules/users/users.module';

/** Queue consumers and the outbox relay. Same code base as the API, no HTTP server. */
@Module({})
export class WorkerConsumersModule {
  static register(): DynamicModule {
    return {
      module: WorkerConsumersModule,
      imports: [
        NotificationsWorkerModule,
        FilesWorkerModule,
        EkubWorkerModule,
        LedgerWorkerModule,
        PaymentsWorkerModule,
        ContributionsWorkerModule,
        PayoutsWorkerModule,
        FinanceWorkerModule,
        OperationsWorkerModule,
        AdministrationWorkerModule,
      ],
      providers: [OutboxRelayProcessor],
      exports: [OutboxRelayProcessor],
    };
  }
}

@Module({})
export class WorkerModule {
  static forRoot(config: AppConfig = loadConfig()): DynamicModule {
    return {
      module: WorkerModule,
      imports: [
        AppConfigModule.forRoot(config),
        LoggerModule.forRoot(buildLoggerParams(config, { service: 'worker' })),
        CommonModule,
        RedisModule,
        QueueModule.forRoot(config),
        AuditModule.register({ admin: false }),
        AccessControlModule,
        FilesModule,
        UsersCoreModule,
        EkubModule.register({ admin: false, http: false }),
        LedgerModule.register({ admin: false, http: false }),
        PaymentsModule.register({ admin: false, http: false }),
        ContributionsModule.register({ http: false }),
        PayoutsModule.register({ admin: false, http: false }),
        FinanceModule.register({ admin: false, http: false }),
        OperationsModule.register({ admin: false, http: false }),
        AdministrationModule.register({ admin: false, http: false }),
        DisputesModule.register({ admin: false, http: false }),
        RiskModule.register({ admin: false, http: false }),
        CollectionsModule.register({ admin: false, http: false }),
        WorkerConsumersModule.register(),
      ],
    };
  }
}
