import { InjectQueue, Processor } from '@nestjs/bullmq';
import { GracefulWorkerHost } from '../queue/graceful-worker-host';
import { Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../persistence/prisma.service';
import { Queues } from '../queue/queues';

/** eventType prefix → destination queues. Events without consumers are simply marked published. */
const ROUTES: Array<{ prefix: string; queues: string[] }> = [
  // Notification fan-out (docs/12 §5.2): the notifications queue maps events to recipients.
  ...[
    'security.',
    'kyc.',
    'membership.',
    'group.',
    'round.',
    'contribution.',
    'obligation.',
    'payout.',
    'refund.',
    'subscription.',
    'dispute.',
    'ekub.',
    'featured.',
    'manual_payment.',
    'agreement.',
    'referral.',
    'chat.',
  ].map((prefix) => ({ prefix, queues: [Queues.NOTIFICATIONS] as string[] })),
  // Discovery read model refresh (debounced by the maintenance worker).
  { prefix: 'group.', queues: [Queues.MAINTENANCE] },
  { prefix: 'membership.', queues: [Queues.MAINTENANCE] },
  // Everyone has paid and every payment is confirmed: the pot moves on now, not at the next
  // scheduled run (which on the serverless host may be hours away).
  { prefix: 'round.collection_complete', queues: [Queues.PAYOUTS] },
];

const BATCH = 200;

interface OutboxRow {
  id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  payload: unknown;
  occurred_at: Date;
}

@Processor(Queues.OUTBOX, { concurrency: 1 })
export class OutboxRelayProcessor extends GracefulWorkerHost implements OnModuleInit {
  private readonly logger = new Logger('OutboxRelay');
  private readonly queues: Map<string, Queue>;

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(Queues.OUTBOX) private readonly outboxQueue: Queue,
    @InjectQueue(Queues.NOTIFICATIONS) notifications: Queue,
    @InjectQueue(Queues.MAINTENANCE) maintenance: Queue,
    @InjectQueue(Queues.PAYOUTS) payouts: Queue,
  ) {
    super();
    this.queues = new Map([
      [Queues.NOTIFICATIONS, notifications],
      [Queues.MAINTENANCE, maintenance],
      [Queues.PAYOUTS, payouts],
    ]);
  }

  async onModuleInit(): Promise<void> {
    await this.outboxQueue.upsertJobScheduler('outbox-relay', { every: 1000 }, { name: 'relay' });
  }

  async process(_job: Job): Promise<{ relayed: number }> {
    return { relayed: await this.relayOnce() };
  }

  /** Relays one batch. Safe to run concurrently across replicas (SKIP LOCKED). */
  async relayOnce(): Promise<number> {
    return this.prisma.inTransaction(async (tx) => {
      const rows = await tx.$queryRaw<OutboxRow[]>`
        SELECT id, event_type, aggregate_type, aggregate_id, payload, occurred_at
          FROM outbox_events
         WHERE published_at IS NULL
         ORDER BY occurred_at
         LIMIT ${BATCH}
         FOR UPDATE SKIP LOCKED`;
      if (rows.length === 0) return 0;

      for (const row of rows) {
        const targets = ROUTES.filter((r) => row.event_type.startsWith(r.prefix)).flatMap((r) => r.queues);
        for (const name of targets) {
          // jobId = outbox id: a relay retried after a crash cannot enqueue twice.
          await this.queues.get(name)!.add(
            row.event_type,
            {
              eventId: row.id,
              aggregateType: row.aggregate_type,
              aggregateId: row.aggregate_id,
              payload: row.payload,
              occurredAt: row.occurred_at,
            },
            { jobId: `${name}-${row.id}` },
          );
        }
      }
      await tx.outboxEvent.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { publishedAt: new Date() },
      });
      this.logger.debug({ count: rows.length }, 'outbox relayed');
      return rows.length;
    });
  }
}
