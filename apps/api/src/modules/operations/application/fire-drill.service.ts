import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Queues } from '../../../common/queue/queues';
import { AuditService } from '../../audit/audit.service';
import type { Principal } from '../../auth/domain/principal';

/**
 * Fire drill (docs/16 Phase 5 exit): enqueues a job that always fails, so the whole failure path
 * runs for real — worker failure → dead-letter row → DLQ alert → log line and on-call webhook.
 * Safe in every environment: it touches no business data.
 */
@Injectable()
export class FireDrillService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @InjectQueue(Queues.OPS) private readonly queue: Queue,
  ) {}

  async start(
    staff: Principal,
    note: string | undefined,
  ): Promise<{ drillId: string; queue: string; jobId: string }> {
    const drillId = randomUUID();
    const jobId = `fire-drill-${drillId}`;
    await this.prisma.inTransaction((tx) =>
      this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.userId,
        action: 'ops.fire_drill_started',
        resourceType: 'fire_drill',
        resourceId: drillId,
        outcome: 'SUCCESS',
        reason: note,
      }),
    );
    await this.queue.add('fire-drill', { drillId }, { jobId, attempts: 1, removeOnFail: { age: 86400 } });
    return { drillId, queue: Queues.OPS, jobId };
  }
}
