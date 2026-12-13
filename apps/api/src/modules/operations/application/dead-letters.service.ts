import { getQueueToken, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryService, ModuleRef } from '@nestjs/core';
import type { DeadLetterJob, DeadLetterStatus, Prisma } from '@prisma/client';
import { Job, Queue } from 'bullmq';
import { AppError } from '../../../common/errors/app-error';
import { decodeCursor, toPage } from '../../../common/http/pagination';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Queues } from '../../../common/queue/queues';
import { Clock } from '../../../common/time/clock';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';
import { AlertsService } from './alerts.service';

/** Money-moving queues: their dead letters page on-call and are never replayed automatically. */
export const FINANCIAL_QUEUES: ReadonlySet<string> = new Set([
  Queues.PAYMENTS,
  Queues.PAYOUTS,
  Queues.CONTRIBUTIONS,
  Queues.RECONCILIATION,
  Queues.LEDGER_INTEGRITY,
  Queues.ROUNDS,
]);

/** Queues whose job data may hold secrets (OTP codes): the payload is not kept. */
const REDACTED_QUEUES: ReadonlySet<string> = new Set([Queues.NOTIFICATIONS_CRITICAL]);

/** Repeating tick jobs: the next tick redoes the work, so their failures are not dead letters. */
const isSchedulerJob = (job: Job) => typeof job.repeatJobKey === 'string' && job.repeatJobKey.length > 0;

/**
 * Dead-letter handling (docs/12 §3): every BullMQ worker in this process reports jobs that
 * exhausted their retries here. They are stored in `dead_letter_jobs`, raise an alert and wait
 * for an operator to replay or discard them after diagnosis.
 */
@Injectable()
export class DeadLettersService implements OnApplicationBootstrap {
  private readonly logger = new Logger('DeadLetters');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly alerts: AlertsService,
    private readonly audit: AuditService,
    private readonly discovery: DiscoveryService,
    private readonly moduleRef: ModuleRef,
  ) {}

  /** Attaches to the workers created by @nestjs/bullmq during module init. */
  onApplicationBootstrap(): void {
    for (const wrapper of this.discovery.getProviders()) {
      const instance = wrapper.instance as unknown;
      if (!(instance instanceof WorkerHost)) continue;
      let worker;
      try {
        worker = instance.worker;
      } catch {
        continue; // not started in this process
      }
      worker.on('failed', (job: Job | undefined, err: Error) => {
        if (!job) return;
        const final = typeof job.finishedOn === 'number' || err.name === 'UnrecoverableError';
        if (!final) return;
        this.capture(worker.name, job, err).catch((e: unknown) =>
          this.logger.error({ err: e, queue: worker.name }, 'dead-letter capture failed'),
        );
      });
    }
  }

  async capture(queue: string, job: Job, err: Error): Promise<DeadLetterJob | null> {
    const financial = FINANCIAL_QUEUES.has(queue);
    if (isSchedulerJob(job) && queue !== Queues.OPS) {
      await this.alerts.raise({
        kind: 'SCHEDULED_JOB_FAILING',
        severity: financial ? 'HIGH' : 'MEDIUM',
        source: queue,
        message: `Scheduled job ${job.name} on ${queue} keeps failing`,
        details: { queue, jobName: job.name, reason: err.message.slice(0, 200) },
        dedupeKey: `tick-failing:${queue}:${job.name}`,
      });
      return null;
    }
    const jobId = String(job.id ?? `${job.name}-${job.timestamp}`).slice(0, 200);
    await this.prisma.deadLetterJob.createMany({
      data: [
        {
          queue,
          jobName: job.name.slice(0, 100),
          jobId,
          payload: REDACTED_QUEUES.has(queue) ? undefined : ((job.data ?? null) as Prisma.InputJsonValue),
          failedReason: (err.message || err.name).slice(0, 1000),
          attemptsMade: job.attemptsMade,
          financial,
        },
      ],
      skipDuplicates: true,
    });
    const row = await this.prisma.deadLetterJob.findUnique({ where: { queue_jobId: { queue, jobId } } });
    await this.alerts.raise({
      kind: 'DLQ_JOB',
      severity: financial ? 'CRITICAL' : 'HIGH',
      source: queue,
      message: `Job ${job.name} on ${queue} exhausted its retries`,
      details: { queue, jobName: job.name, jobId, deadLetterId: row?.id ?? null },
      dedupeKey: `dlq:${queue}`,
    });
    this.logger.error({ queue, jobName: job.name, jobId, financial }, 'job moved to dead letters');
    return row;
  }

  async list(q: {
    status?: DeadLetterStatus;
    queue?: string;
    financial?: boolean;
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor(q.cursor);
    const rows = await this.prisma.deadLetterJob.findMany({
      where: {
        ...(q.status && { status: q.status }),
        ...(q.queue && { queue: q.queue }),
        ...(q.financial !== undefined && { financial: q.financial }),
        ...(after && { id: { lt: after.id } }),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
    });
    return toPage(
      rows,
      q.limit,
      (r) => this.view(r),
      (r) => ({ id: r.id }),
    );
  }

  async get(id: string) {
    const row = await this.prisma.deadLetterJob.findUnique({ where: { id } });
    if (!row) throw new AppError('NOT_FOUND');
    return this.view(row, true);
  }

  /** Re-enqueues the stored job under a new id; the original stays as the record. */
  async replay(staff: Principal, id: string, note: string) {
    return this.decide(staff, id, 'REPLAYED', note, async (row) => {
      if (row.payload === null) throw new AppError('DEAD_LETTER_NOT_REPLAYABLE');
      const queue = this.moduleRef.get<Queue>(getQueueToken(row.queue), { strict: false });
      await queue.add(row.jobName, row.payload, { jobId: `replay-${row.id}` });
    });
  }

  async discard(staff: Principal, id: string, note: string) {
    return this.decide(staff, id, 'DISCARDED', note);
  }

  private async decide(
    staff: Principal,
    id: string,
    to: 'REPLAYED' | 'DISCARDED',
    note: string,
    effect?: (row: DeadLetterJob) => Promise<void>,
  ) {
    return this.prisma.inTransaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM dead_letter_jobs WHERE id = ${id}::uuid FOR UPDATE`;
      const row = await tx.deadLetterJob.findUnique({ where: { id } });
      if (!row) throw new AppError('NOT_FOUND');
      if (row.status !== 'OPEN') throw new AppError('DEAD_LETTER_STATE_INVALID');
      await effect?.(row);
      const updated = await tx.deadLetterJob.update({
        where: { id },
        data: {
          status: to,
          decidedById: staff.userId,
          decidedAt: this.clock.now(),
          note: note.slice(0, 1000),
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: to === 'REPLAYED' ? 'ops.dead_letter_replayed' : 'ops.dead_letter_discarded',
        resourceType: 'dead_letter_job',
        resourceId: id,
        outcome: 'SUCCESS',
        reason: note,
        changes: { queue: row.queue, jobName: row.jobName, financial: row.financial },
      });
      return this.view(updated);
    });
  }

  private view(r: DeadLetterJob, withPayload = false) {
    return {
      id: r.id,
      queue: r.queue,
      jobName: r.jobName,
      jobId: r.jobId,
      failedReason: r.failedReason,
      attemptsMade: r.attemptsMade,
      financial: r.financial,
      status: r.status,
      replayable: r.payload !== null,
      decidedById: r.decidedById,
      decidedAt: r.decidedAt,
      note: r.note,
      createdAt: r.createdAt,
      ...(withPayload && { payload: r.payload }),
    };
  }
}
