import { InjectQueue, Processor } from '@nestjs/bullmq';
import { DynamicModule, Logger, Module, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import { ADDIS_ABABA_TZ } from '../../common/time/clock';
import {
  AdminApprovalsController,
  AdminFeeSchedulesController,
  AdminFinanceActionsController,
  AdminReconciliationController,
  AdminRefundsController,
  AdminSubscriptionsController,
  SubscriptionsController,
} from './api/finance.controllers';
import { AdjustmentsService } from './application/adjustments.service';
import { ApprovalsService } from './application/approvals.service';
import { FeeSchedulesService } from './application/fee-schedules.service';
import { ReconciliationService } from './application/reconciliation.service';
import { RefundsService } from './application/refunds.service';
import { SubscriptionsService } from './application/subscriptions.service';

const SERVICES = [
  ApprovalsService,
  RefundsService,
  AdjustmentsService,
  ReconciliationService,
  FeeSchedulesService,
  SubscriptionsService,
];

const ADMIN_CONTROLLERS = [
  AdminApprovalsController,
  AdminRefundsController,
  AdminReconciliationController,
  AdminFinanceActionsController,
  AdminFeeSchedulesController,
  AdminSubscriptionsController,
];

/** Finance back office: approvals, refunds, reconciliation, adjustments, fees, subscriptions (docs/08). */
@Module({})
export class FinanceModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: FinanceModule,
      global: true,
      controllers: http ? [SubscriptionsController, ...(opts.admin ? ADMIN_CONTROLLERS : [])] : [],
      providers: SERVICES,
      exports: SERVICES,
    };
  }
}

/** reconciliation queue (docs/12): daily statement run, refund sweep, approval and subscription expiry. */
@Processor(Queues.RECONCILIATION, { concurrency: 1 })
export class FinanceProcessor extends GracefulWorkerHost implements OnModuleInit {
  private readonly logger = new Logger('FinanceJobs');

  constructor(
    private readonly recon: ReconciliationService,
    private readonly refunds: RefundsService,
    private readonly approvals: ApprovalsService,
    private readonly subscriptions: SubscriptionsService,
    @InjectQueue(Queues.RECONCILIATION) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'recon-daily',
      { pattern: '0 0 2 * * *', tz: ADDIS_ABABA_TZ },
      { name: 'daily-recon' },
    );
    await this.queue.upsertJobScheduler('refunds-sweep', { every: 60_000 }, { name: 'refunds-sweep' });
    await this.queue.upsertJobScheduler(
      'approvals-expire',
      { every: 15 * 60_000 },
      { name: 'approvals-expire' },
    );
    await this.queue.upsertJobScheduler(
      'subscriptions-expire',
      { every: 60 * 60_000 },
      { name: 'subscriptions-expire' },
    );
  }

  async process(job: Job): Promise<unknown> {
    switch (job.name) {
      case 'daily-recon': {
        const runs = await this.recon.daily();
        this.logger.log({ runs }, 'daily reconciliation');
        return { runs };
      }
      case 'refunds-sweep':
        return this.refunds.sweep();
      case 'approvals-expire':
        return { expired: await this.approvals.expireStale() };
      case 'subscriptions-expire':
        return { users: await this.subscriptions.expireEnded() };
      default:
        return { ignored: job.name };
    }
  }
}

@Module({ providers: [FinanceProcessor] })
export class FinanceWorkerModule {}
