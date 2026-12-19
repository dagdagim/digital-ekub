import { InjectQueue, Processor } from '@nestjs/bullmq';
import { DynamicModule, Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Job, Queue, UnrecoverableError } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import { AdminOperationsController } from './api/operations.controller';
import { AlertsService } from './application/alerts.service';
import { DeadLettersService } from './application/dead-letters.service';
import { FireDrillService } from './application/fire-drill.service';
import { OpsJobs } from './application/ops-jobs';
import { OpsMetrics } from './application/ops-metrics';
import { OpsMonitor } from './application/ops-monitor';

const SERVICES = [AlertsService, DeadLettersService, OpsJobs, OpsMonitor, FireDrillService];

/** Alerting, dead letters, the operations monitor and fire drills (docs/12 §3, docs/14). */
@Module({})
export class OperationsModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: OperationsModule,
      global: true,
      imports: [DiscoveryModule],
      controllers: http && opts.admin ? [AdminOperationsController] : [],
      // The monitor runs in the worker (ops queue), so its gauges are exported there.
      providers: http ? SERVICES : [...SERVICES, OpsMetrics],
      exports: SERVICES,
    };
  }
}

/** The `ops` queue: registered ticks (monitor, dispute SLA, risk rules) and fire drills. */
@Processor(Queues.OPS, { concurrency: 2 })
export class OpsProcessor extends GracefulWorkerHost implements OnApplicationBootstrap {
  private readonly logger = new Logger('OpsJobs');

  constructor(
    private readonly jobs: OpsJobs,
    @InjectQueue(Queues.OPS) private readonly queue: Queue,
  ) {
    super();
  }

  /** After every module registered its ticks. */
  async onApplicationBootstrap(): Promise<void> {
    for (const [name, every] of this.jobs.scheduled()) {
      await this.queue.upsertJobScheduler(name, { every }, { name });
    }
  }

  async process(job: Job<Record<string, unknown>>): Promise<unknown> {
    if (job.name === 'fire-drill') {
      this.logger.warn({ drillId: job.data.drillId }, 'fire drill job failing on purpose');
      throw new UnrecoverableError(`FIRE_DRILL ${String(job.data.drillId)}: deliberate failure`);
    }
    const handler = this.jobs.get(job.name);
    if (!handler) return { ignored: job.name };
    return handler.run(job.data ?? {});
  }
}

@Module({ providers: [OpsProcessor] })
export class OperationsWorkerModule {}
