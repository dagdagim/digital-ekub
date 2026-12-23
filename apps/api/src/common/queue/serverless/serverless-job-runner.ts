import { WorkerHost } from '@nestjs/bullmq';
import { PROCESSOR_METADATA } from '@nestjs/bullmq/dist/bull.constants';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { DiscoveryService, ModuleRef, Reflector } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import type { Job } from 'bullmq';
import { DeadLettersService } from '../../../modules/operations/application/dead-letters.service';
import { OutboxRelayProcessor } from '../../outbox/outbox-relay.processor';
import { PrismaService } from '../../persistence/prisma.service';
import { FieldCipher } from '../../security/field-cipher';
import {
  DEFAULT_ATTEMPTS,
  DEFAULT_BACKOFF,
  JobSignal,
  nextDailyRun,
  ScheduleRegistry,
  sealAad,
} from './db-queue';
import { runAfterResponse } from './run-after-response';

/** A claimed job is locked for longer than the longest function run (300 s on Vercel). */
const LOCK = '6 minutes';
const CRITICAL_QUEUE = 'notifications-critical';
/** Work started by a request or a newly queued job gets this long (after the response). */
export const KICK_BUDGET_MS = 25_000;

export interface RunSummary {
  scheduled: number;
  relayed: number;
  processed: number;
  failed: number;
  /** True when the time budget ran out with work possibly left. */
  more: boolean;
}

interface ClaimedRow {
  id: string;
  queue: string;
  name: string;
  job_key: string;
  data: unknown;
  sealed_data: Uint8Array | null;
  attempts_made: number;
  max_attempts: number;
  backoff_type: string;
  backoff_ms: number;
  remove_on_complete: boolean;
  repeat_job_key: string | null;
  created_at: Date;
}

/**
 * DEPLOY_TARGET=vercel: runs the jobs of the Postgres-backed queues with the same @Processor
 * classes the BullMQ worker uses. `kick` runs after every changing request (the database is
 * awake then); `tick` runs on the external schedule and also enqueues due repeating jobs.
 * Claims use FOR UPDATE SKIP LOCKED, so concurrent function instances never run a job twice.
 */
@Injectable()
export class ServerlessJobRunner implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('ServerlessJobs');
  private readonly handlers = new Map<string, WorkerHost>();
  private running: Promise<RunSummary> | null = null;
  private again = false;
  private closed = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: FieldCipher,
    private readonly schedules: ScheduleRegistry,
    private readonly signal: JobSignal,
    private readonly discovery: DiscoveryService,
    private readonly reflector: Reflector,
    private readonly moduleRef: ModuleRef,
  ) {}

  onApplicationBootstrap(): void {
    for (const wrapper of this.discovery.getProviders()) {
      const { instance, metatype } = wrapper;
      if (!metatype || !(instance instanceof WorkerHost)) continue;
      const meta = this.reflector.get<{ name?: string } | undefined>(PROCESSOR_METADATA, metatype);
      if (meta?.name) this.handlers.set(meta.name, instance);
    }
    this.signal.subscribe(() => this.kickInBackground());
  }

  /** Stops new runs and waits for the current one, before the database connection closes. */
  async onModuleDestroy(): Promise<void> {
    this.closed = true;
    await this.idle();
  }

  /** Starts (or extends) a run without waiting for it; kept alive past the response on Vercel. */
  kickInBackground(budgetMs = KICK_BUDGET_MS): void {
    if (this.closed) return;
    const task = this.kick(budgetMs).catch((err: unknown) =>
      this.logger.error({ err }, 'background job run failed'),
    );
    runAfterResponse(task);
  }

  /** Scheduled run: enqueue due repeating jobs, prune old rows, then work until the budget ends. */
  async tick(budgetMs: number): Promise<RunSummary> {
    const scheduled = await this.enqueueDueSchedules();
    await this.prune();
    const summary = await this.kick(budgetMs);
    return { ...summary, scheduled: summary.scheduled + scheduled };
  }

  /** Relays the outbox and runs due jobs. Calls during a run join it and extend it once. */
  kick(budgetMs: number): Promise<RunSummary> {
    if (this.closed)
      return Promise.resolve({ scheduled: 0, relayed: 0, processed: 0, failed: 0, more: false });
    if (this.running) {
      this.again = true;
      return this.running;
    }
    const deadline = Date.now() + budgetMs;
    this.running = (async () => {
      const total: RunSummary = { scheduled: 0, relayed: 0, processed: 0, failed: 0, more: false };
      do {
        this.again = false;
        await this.drain(deadline, total);
      } while (this.again && Date.now() < deadline);
      return total;
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Resolves when no run is in progress in this instance (tests, graceful shutdown). */
  async idle(): Promise<void> {
    while (this.running) await this.running.catch(() => undefined);
  }

  private async drain(deadline: number, total: RunSummary): Promise<void> {
    const relay = this.handlers.get('outbox') as OutboxRelayProcessor | undefined;
    let relayNeeded = true;
    while (Date.now() < deadline) {
      const relayed: number = relayNeeded && relay ? await relay.relayOnce() : 0;
      total.relayed += relayed;
      const job = await this.claim();
      if (job) {
        if (await this.run(job)) total.processed++;
        else total.failed++;
      }
      // A job may have written outbox events; a full relay batch may have more behind it.
      relayNeeded = job !== null || relayed > 0;
      if (!job && relayed === 0) return;
    }
    total.more = true;
  }

  private async claim(): Promise<ClaimedRow | null> {
    const rows = await this.prisma.$queryRaw<ClaimedRow[]>`
      UPDATE serverless_jobs j
         SET status = 'ACTIVE', locked_until = now() + ${LOCK}::interval
       WHERE j.id = (
         SELECT id FROM serverless_jobs
          WHERE (status = 'WAITING' AND run_at <= now())
             OR (status = 'ACTIVE' AND locked_until < now())
          ORDER BY (queue = ${CRITICAL_QUEUE}) DESC, run_at
          LIMIT 1
          FOR UPDATE SKIP LOCKED)
      RETURNING j.id, j.queue, j.name, j.job_key, j.data, j.sealed_data, j.attempts_made, j.max_attempts,
                j.backoff_type, j.backoff_ms, j.remove_on_complete, j.repeat_job_key, j.created_at`;
    return rows[0] ?? null;
  }

  /** Runs one claimed job; true on success. Failures retry with backoff or become dead letters. */
  private async run(row: ClaimedRow): Promise<boolean> {
    const job = {
      id: row.job_key,
      name: row.name,
      queueName: row.queue,
      data: null as unknown,
      opts: { attempts: row.max_attempts, backoff: { type: row.backoff_type, delay: row.backoff_ms } },
      attemptsMade: row.attempts_made,
      timestamp: row.created_at.getTime(),
      repeatJobKey: row.repeat_job_key ?? undefined,
      finishedOn: undefined as number | undefined,
    };
    try {
      const handler = this.handlers.get(row.queue);
      if (!handler) throw new Error(`no processor for queue ${row.queue}`);
      job.data = row.sealed_data
        ? JSON.parse(this.cipher.decrypt(row.sealed_data, sealAad(row.queue, row.job_key)))
        : row.data;
      await handler.process(job as unknown as Job);
    } catch (e) {
      await this.fail(row, job, e instanceof Error ? e : new Error(String(e)));
      return false;
    }
    if (row.remove_on_complete) {
      await this.prisma.serverlessJob.deleteMany({ where: { id: row.id } });
    } else {
      await this.prisma.serverlessJob.updateMany({
        where: { id: row.id },
        data: { status: 'DONE', finishedAt: new Date(), lockedUntil: null, sealedData: null },
      });
    }
    return true;
  }

  private async fail(
    row: ClaimedRow,
    job: { attemptsMade: number; finishedOn?: number },
    err: Error,
  ): Promise<void> {
    const attempts = row.attempts_made + 1;
    const final = attempts >= row.max_attempts || err.name === 'UnrecoverableError';
    const lastError = (err.message || err.name).slice(0, 1000);
    if (!final) {
      const delay = row.backoff_type === 'fixed' ? row.backoff_ms : row.backoff_ms * 2 ** (attempts - 1);
      await this.prisma.serverlessJob.updateMany({
        where: { id: row.id },
        data: {
          status: 'WAITING',
          attemptsMade: attempts,
          runAt: new Date(Date.now() + delay),
          lastError,
          lockedUntil: null,
        },
      });
      this.logger.warn(
        { queue: row.queue, jobName: row.name, attempts, err: lastError },
        'job failed, will retry',
      );
      return;
    }
    await this.prisma.serverlessJob.updateMany({
      where: { id: row.id },
      data: {
        status: 'FAILED',
        attemptsMade: attempts,
        lastError,
        finishedAt: new Date(),
        lockedUntil: null,
        sealedData: null, // never keep an OTP payload after the last attempt
      },
    });
    job.attemptsMade = attempts;
    job.finishedOn = Date.now();
    try {
      const deadLetters = this.moduleRef.get(DeadLettersService, { strict: false });
      await deadLetters.capture(row.queue, job as unknown as Job, err);
    } catch (e) {
      this.logger.error({ err: e, queue: row.queue, jobName: row.name }, 'dead-letter capture failed');
    }
  }

  /** Makes sure every schedule declared in code has a row, then enqueues those that are due. */
  private async enqueueDueSchedules(): Promise<number> {
    const defs = this.schedules.all();
    if (defs.length === 0) return 0;
    const now = new Date();
    await this.prisma.serverlessJobSchedule.createMany({
      data: defs.map((d) => ({
        queue: d.queue,
        schedulerId: d.schedulerId,
        nextRunAt: d.repeat.pattern ? nextDailyRun(d.repeat.pattern, d.repeat.tz, now) : now,
      })),
      skipDuplicates: true,
    });
    const byKey = new Map(defs.map((d) => [`${d.queue}\u0000${d.schedulerId}`, d]));
    return this.prisma.inTransaction(async (tx) => {
      const due = await tx.$queryRaw<Array<{ queue: string; scheduler_id: string; next_run_at: Date }>>`
        SELECT queue, scheduler_id, next_run_at FROM serverless_job_schedules
         WHERE next_run_at <= now()
         FOR UPDATE SKIP LOCKED`;
      let count = 0;
      for (const row of due) {
        const def = byKey.get(`${row.queue}\u0000${row.scheduler_id}`);
        if (!def) continue; // schedule removed from the code: left alone, harmless
        const next = def.repeat.pattern
          ? nextDailyRun(def.repeat.pattern, def.repeat.tz, now)
          : new Date(now.getTime() + def.repeat.every!);
        await tx.serverlessJobSchedule.update({
          where: { queue_schedulerId: { queue: row.queue, schedulerId: row.scheduler_id } },
          data: { nextRunAt: next, lastRunAt: now },
        });
        const created = await tx.serverlessJob.createMany({
          data: [
            {
              queue: def.queue,
              name: def.jobName.slice(0, 100),
              jobKey: `repeat:${def.schedulerId}:${row.next_run_at.getTime()}`,
              data: (def.data ?? {}) as Prisma.InputJsonValue,
              maxAttempts: DEFAULT_ATTEMPTS,
              backoffType: DEFAULT_BACKOFF.type,
              backoffMs: DEFAULT_BACKOFF.delay,
              repeatJobKey: def.schedulerId,
            },
          ],
          skipDuplicates: true,
        });
        count += created.count;
      }
      return count;
    });
  }

  /** Same retention as the BullMQ defaults: completed 1 hour, failed 7 days. */
  private async prune(): Promise<void> {
    await this.prisma.$executeRaw`
      DELETE FROM serverless_jobs
       WHERE (status = 'DONE' AND finished_at < now() - interval '1 hour')
          OR (status = 'FAILED' AND finished_at < now() - interval '7 days')`;
  }
}
