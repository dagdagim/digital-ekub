import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../../persistence/prisma.service';
import type { FieldCipher } from '../../security/field-cipher';

/**
 * DEPLOY_TARGET=vercel: a Postgres-backed stand-in for the parts of the BullMQ `Queue` API this
 * code base uses (add, upsertJobScheduler, getJobCounts, isPaused). Jobs are run by
 * ServerlessJobRunner after each changing request and on the scheduled run.
 * Semantics kept from BullMQ: jobId de-duplication, attempts with fixed/exponential backoff,
 * delays, removeOnComplete, and the shared default job options of QueueModule.
 */

/** Queues whose payloads may hold secrets (OTP codes): sealed at rest, deleted when done. */
export const SEALED_QUEUES: ReadonlySet<string> = new Set(['notifications-critical']);

export const DEFAULT_ATTEMPTS = 5;
export const DEFAULT_BACKOFF = { type: 'exponential', delay: 5_000 } as const;

export interface DbJobOptions {
  jobId?: string;
  delay?: number;
  attempts?: number;
  backoff?: number | { type: string; delay?: number };
  removeOnComplete?: boolean | number | { age?: number; count?: number };
  removeOnFail?: unknown;
}

export interface RepeatSpec {
  every?: number;
  pattern?: string;
  tz?: string;
}

export interface ScheduleDefinition {
  queue: string;
  schedulerId: string;
  repeat: RepeatSpec;
  jobName: string;
  data: unknown;
}

/** Repeating jobs declared in code (upsertJobScheduler in onModuleInit). Shared by all queues. */
export class ScheduleRegistry {
  private readonly defs = new Map<string, ScheduleDefinition>();

  set(def: ScheduleDefinition): void {
    if (!def.repeat.every && !def.repeat.pattern)
      throw new Error(`schedule ${def.schedulerId}: every or pattern required`);
    if (def.repeat.pattern) nextDailyRun(def.repeat.pattern, def.repeat.tz, new Date()); // fail fast
    this.defs.set(`${def.queue}\u0000${def.schedulerId}`, def);
  }

  all(): ScheduleDefinition[] {
    return [...this.defs.values()];
  }
}

/**
 * Lets the runner start as soon as an immediate job is queued, wherever it came from (a read-only
 * request, a service call, another job). The runner subscribes at bootstrap.
 */
export class JobSignal {
  private listener: (() => void) | null = null;

  subscribe(listener: () => void): void {
    this.listener = listener;
  }

  jobAdded(): void {
    const listener = this.listener;
    if (listener) setImmediate(listener); // after the caller's current step
  }
}

const JOB_STATES = ['waiting', 'active', 'delayed', 'failed', 'completed'] as const;

export class DbQueue {
  constructor(
    readonly name: string,
    private readonly prisma: PrismaService,
    private readonly cipher: FieldCipher,
    private readonly schedules: ScheduleRegistry,
    private readonly signal: JobSignal,
  ) {}

  async add(name: string, data: unknown, opts: DbJobOptions = {}): Promise<{ id: string; name: string }> {
    const jobKey = (opts.jobId ?? randomUUID()).slice(0, 200);
    const backoff =
      typeof opts.backoff === 'number'
        ? { type: 'fixed', delay: opts.backoff }
        : (opts.backoff ?? DEFAULT_BACKOFF);
    const sealed = SEALED_QUEUES.has(this.name);
    const json = JSON.stringify(data ?? null);
    await this.prisma.serverlessJob.createMany({
      data: [
        {
          queue: this.name,
          name: name.slice(0, 100),
          jobKey,
          data: sealed ? Prisma.DbNull : (JSON.parse(json) as Prisma.InputJsonValue),
          sealedData: sealed ? this.cipher.encrypt(json, sealAad(this.name, jobKey)) : null,
          runAt: new Date(Date.now() + Math.max(0, opts.delay ?? 0)),
          maxAttempts: Math.max(1, opts.attempts ?? DEFAULT_ATTEMPTS),
          backoffType: backoff.type === 'fixed' ? 'fixed' : 'exponential',
          backoffMs: Math.max(0, backoff.delay ?? 0),
          removeOnComplete: sealed || opts.removeOnComplete === true,
        },
      ],
      skipDuplicates: true, // same jobId as a job still kept: ignored, as in BullMQ
    });
    if (!opts.delay || opts.delay <= 0) this.signal.jobAdded();
    return { id: jobKey, name };
  }

  async upsertJobScheduler(
    schedulerId: string,
    repeat: RepeatSpec,
    template: { name?: string; data?: unknown } = {},
  ): Promise<void> {
    this.schedules.set({
      queue: this.name,
      schedulerId,
      repeat,
      jobName: template.name ?? schedulerId,
      data: template.data ?? {},
    });
    return Promise.resolve();
  }

  async getJobCounts(...states: string[]): Promise<Record<string, number>> {
    const rows = await this.prisma.$queryRaw<Array<{ state: string; n: bigint }>>`
      SELECT CASE
               WHEN status = 'WAITING' AND run_at > now() THEN 'delayed'
               WHEN status = 'WAITING' THEN 'waiting'
               WHEN status = 'ACTIVE' THEN 'active'
               WHEN status = 'DONE' THEN 'completed'
               ELSE 'failed'
             END AS state, count(*) AS n
        FROM serverless_jobs WHERE queue = ${this.name}
       GROUP BY 1`;
    const found = new Map(rows.map((r) => [r.state, Number(r.n)]));
    const wanted = states.length > 0 ? states : [...JOB_STATES];
    return Object.fromEntries(wanted.map((s) => [s, found.get(s) ?? 0]));
  }

  isPaused(): Promise<boolean> {
    return Promise.resolve(false);
  }

  close(): Promise<void> {
    return Promise.resolve();
  }
}

export function sealAad(queue: string, jobKey: string): string {
  return `serverless-job:${queue}:${jobKey}`;
}

/**
 * Next run of a daily cron pattern "s m h * * *" (the only form the schedulers use) in a time
 * zone, strictly after `after`. Anything else is rejected at registration.
 */
export function nextDailyRun(pattern: string, tz: string | undefined, after: Date): Date {
  const m = /^(\d{1,2}) (\d{1,2}) (\d{1,2}) \* \* \*$/.exec(pattern.trim());
  if (!m) throw new Error(`unsupported cron pattern in serverless mode: "${pattern}"`);
  const [sec, min, hour] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (sec > 59 || min > 59 || hour > 23) throw new Error(`invalid cron pattern: "${pattern}"`);
  const zone = tz ?? 'UTC';
  for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
    const day = new Date(after.getTime() + dayOffset * 86_400_000);
    const { y, mo, d } = zonedDate(day, zone);
    // Wall-clock time in the zone -> UTC, using the zone offset at that moment.
    const guess = Date.UTC(y, mo - 1, d, hour, min, sec);
    const candidate = new Date(guess - zoneOffsetMs(new Date(guess), zone));
    if (candidate.getTime() > after.getTime()) return candidate;
  }
  throw new Error('unreachable');
}

function zonedDate(at: Date, tz: string): { y: number; mo: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  })
    .formatToParts(at)
    .reduce<Record<string, number>>(
      (acc, p) => (p.type === 'literal' ? acc : { ...acc, [p.type]: Number(p.value) }),
      {},
    );
  return { y: parts.year!, mo: parts.month!, d: parts.day! };
}

/** Offset of `tz` from UTC at `at`, in ms (positive east of UTC). */
function zoneOffsetMs(at: Date, tz: string): number {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  })
    .formatToParts(at)
    .reduce<Record<string, number>>(
      (acc, x) => (x.type === 'literal' ? acc : { ...acc, [x.type]: Number(x.value) }),
      {},
    );
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}
