import { InjectQueue, Processor } from '@nestjs/bullmq';
import { DynamicModule, Logger, Module, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import { ADDIS_ABABA_TZ } from '../../common/time/clock';
import { AdminLedgerController } from './api/ledger.controller';
import { LedgerIntegrityService } from './application/integrity.service';
import { LedgerService } from './application/ledger.service';
import { SystemFlags } from './application/system-flags';

const SERVICES = [LedgerService, LedgerIntegrityService, SystemFlags];

/** Double-entry ledger: posting, reversal, balances, integrity (docs/08). */
@Module({})
export class LedgerModule {
  static register(opts: { admin: boolean; http?: boolean }): DynamicModule {
    const http = opts.http ?? true;
    return {
      module: LedgerModule,
      global: true,
      controllers: http && opts.admin ? [AdminLedgerController] : [],
      providers: SERVICES,
      exports: SERVICES,
    };
  }
}

/** Nightly integrity run at 03:00 Addis Ababa (docs/12). */
@Processor(Queues.LEDGER_INTEGRITY, { concurrency: 1 })
export class LedgerIntegrityProcessor extends GracefulWorkerHost implements OnModuleInit {
  private readonly logger = new Logger('LedgerIntegrityJob');

  constructor(
    private readonly integrity: LedgerIntegrityService,
    @InjectQueue(Queues.LEDGER_INTEGRITY) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'ledger-integrity-nightly',
      { pattern: '0 0 3 * * *', tz: ADDIS_ABABA_TZ },
      { name: 'integrity' },
    );
  }

  async process(_job: Job): Promise<{ ok: boolean; findings: number }> {
    const report = await this.integrity.run();
    this.logger.log({ ok: report.ok, findings: report.findings.length }, 'ledger integrity run');
    return { ok: report.ok, findings: report.findings.length };
  }
}

@Module({ providers: [LedgerIntegrityProcessor] })
export class LedgerWorkerModule {}
