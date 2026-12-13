import { InjectQueue, Processor } from '@nestjs/bullmq';
import { DynamicModule, Logger, Module, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import {
  AdminTransactionsController,
  PaymentsController,
  PaymentWebhooksController,
} from './api/payments.controllers';
import { PaymentsService } from './application/payments.service';
import { SettlementRouter } from './application/settlement-router';
import { WebhooksService } from './application/webhooks.service';
import { ProviderRegistry } from './infrastructure/providers/provider.registry';
import { SandboxPaymentAdapter } from './infrastructure/providers/sandbox.adapter';

const SERVICES = [
  SandboxPaymentAdapter,
  ProviderRegistry,
  SettlementRouter,
  PaymentsService,
  WebhooksService,
];

/** Provider port, adapters, payment state machine, webhooks (docs/09). */
@Module({})
export class PaymentsModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: PaymentsModule,
      global: true,
      controllers: http
        ? [
            PaymentsController,
            PaymentWebhooksController,
            ...(opts.admin ? [AdminTransactionsController] : []),
          ]
        : [],
      providers: SERVICES,
      exports: SERVICES,
    };
  }
}

/** payments queue (docs/12): webhook processing, status polling, expiry. */
@Processor(Queues.PAYMENTS, { concurrency: 20 })
export class PaymentsProcessor extends GracefulWorkerHost implements OnModuleInit {
  private readonly logger = new Logger('PaymentsJobs');

  constructor(
    private readonly payments: PaymentsService,
    private readonly webhooks: WebhooksService,
    @InjectQueue(Queues.PAYMENTS) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler('payments-poll', { every: 60_000 }, { name: 'poll-pending' });
    await this.queue.upsertJobScheduler('payments-expire', { every: 300_000 }, { name: 'expire-stale' });
  }

  async process(job: Job<{ webhookId?: string; claimed?: string }>): Promise<unknown> {
    switch (job.name) {
      case 'process-webhook':
        await this.webhooks.process(job.data.webhookId!, job.data.claimed);
        return { processed: job.data.webhookId };
      case 'poll-pending': {
        const polled = await this.payments.pollPending();
        if (polled) this.logger.log({ polled }, 'polled pending payments');
        return { polled };
      }
      case 'expire-stale':
        return { checked: await this.payments.expireStale() };
      default:
        return { ignored: job.name };
    }
  }
}

@Module({ providers: [PaymentsProcessor] })
export class PaymentsWorkerModule {}
