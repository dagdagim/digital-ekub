import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Locale } from '@prisma/client';
import { Queue } from 'bullmq';
import { Queues } from '../../../common/queue/queues';
import { CriticalTemplateKey } from '../domain/sms-templates';

export interface CriticalSmsJob {
  to: string;
  template: CriticalTemplateKey;
  locale: Locale;
  vars: Record<string, string>;
}

/**
 * Enqueues time-critical SMS (OTP, security alerts) on a dedicated queue.
 * OTP job payloads are removed from Redis as soon as they complete or after 10 minutes.
 */
@Injectable()
export class CriticalSmsService {
  constructor(@InjectQueue(Queues.NOTIFICATIONS_CRITICAL) private readonly queue: Queue<CriticalSmsJob>) {}

  async enqueue(job: CriticalSmsJob, dedupeId: string): Promise<void> {
    await this.queue.add('sms', job, {
      jobId: dedupeId,
      attempts: 3,
      backoff: { type: 'fixed', delay: 10_000 },
      removeOnComplete: true,
      removeOnFail: { age: 600 },
    });
  }
}
