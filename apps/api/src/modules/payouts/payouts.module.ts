import { InjectQueue, Processor } from '@nestjs/bullmq';
import { DynamicModule, Logger, Module, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import { AdminPayoutsController, PayoutsController } from './api/payouts.controllers';
import { PayoutEligibility } from './application/eligibility.service';
import { PayoutExecution } from './application/payout-execution';
import { PayoutRecords } from './application/payout-records';
import { PayoutSettlement } from './application/payout-settlement';
import { PayoutsService } from './application/payouts.service';
import { RoundProgress } from './application/round-progress';

const SERVICES = [
  PayoutRecords,
  PayoutEligibility,
  RoundProgress,
  PayoutSettlement,
  PayoutExecution,
  PayoutsService,
];

/** Eligibility, maker-checker, execution, confirmation and reversal of payouts (docs/07 §4). */
@Module({})
export class PayoutsModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: PayoutsModule,
      global: true,
      controllers: http ? [PayoutsController, ...(opts.admin ? [AdminPayoutsController] : [])] : [],
      providers: SERVICES,
      exports: SERVICES,
    };
  }
}

/** payouts queue (docs/12): execution, status polling, sweeps, round progression. */
@Processor(Queues.PAYOUTS, { concurrency: 5 })
export class PayoutsProcessor extends GracefulWorkerHost implements OnModuleInit {
  private readonly logger = new Logger('PayoutsJobs');

  constructor(
    private readonly execution: PayoutExecution,
    private readonly rounds: RoundProgress,
    @InjectQueue(Queues.PAYOUTS) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler('payouts-poll', { every: 60_000 }, { name: 'poll-submitted' });
    await this.queue.upsertJobScheduler('payouts-sweep', { every: 60_000 }, { name: 'sweep' });
    await this.queue.upsertJobScheduler('payouts-rounds', { every: 60_000 }, { name: 'advance-rounds' });
  }

  async process(job: Job<{ requestId?: string }>): Promise<unknown> {
    switch (job.name) {
      case 'execute':
        return { outcome: await this.execution.execute(job.data.requestId!) };
      case 'poll-submitted':
        return this.execution.pollSubmitted();
      case 'sweep':
        return this.execution.sweep();
      // A round's collection just completed (relayed from the outbox): move it on right away.
      case 'round.collection_complete':
      case 'advance-rounds': {
        const moved = await this.rounds.advance();
        if (moved) this.logger.log({ moved }, 'rounds advanced');
        return { moved };
      }
      default:
        return { ignored: job.name };
    }
  }
}

@Module({ providers: [PayoutsProcessor] })
export class PayoutsWorkerModule {}
