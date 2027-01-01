import { InjectQueue, Processor } from '@nestjs/bullmq';
import { DynamicModule, Logger, Module, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import {
  ContributionRecordsController,
  ContributionsController,
  GroupContributionsController,
  ReceiptVerificationController,
} from './api/contributions.controllers';
import { AdminMoneyRecordController, MoneyRecordController } from './api/money-record.controllers';
import { ContributionSettlement } from './application/contribution-settlement';
import { ContributionsService } from './application/contributions.service';
import { MoneyRecordService } from './application/money-record.service';
import { ObligationSettlement } from './application/obligations';

const SERVICES = [ObligationSettlement, ContributionSettlement, ContributionsService, MoneyRecordService];

/** Obligations, custodial and tracking contributions, receipts (docs/07 §2, §6). */
@Module({})
export class ContributionsModule {
  static register(opts: { http?: boolean; admin?: boolean } = {}): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: ContributionsModule,
      global: true,
      controllers: http
        ? [
            ContributionsController,
            ContributionRecordsController,
            GroupContributionsController,
            ReceiptVerificationController,
            MoneyRecordController,
            ...(opts.admin ? [AdminMoneyRecordController] : []),
          ]
        : [],
      providers: SERVICES,
      exports: SERVICES,
    };
  }
}

/** contributions queue: attestation escalation (docs/07 §2.2). */
@Processor(Queues.CONTRIBUTIONS, { concurrency: 1 })
export class ContributionsProcessor extends GracefulWorkerHost implements OnModuleInit {
  private readonly logger = new Logger('ContributionsJobs');

  constructor(
    private readonly contributions: ContributionsService,
    @InjectQueue(Queues.CONTRIBUTIONS) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler('attestation-escalation', { every: 3_600_000 }, { name: 'escalate' });
  }

  async process(job: Job): Promise<unknown> {
    if (job.name !== 'escalate') return { ignored: job.name };
    const escalated = await this.contributions.escalateStaleAttestations();
    if (escalated) this.logger.log({ escalated }, 'attestations escalated');
    return { escalated };
  }
}

@Module({ providers: [ContributionsProcessor] })
export class ContributionsWorkerModule {}
