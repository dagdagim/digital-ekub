import { Processor } from '@nestjs/bullmq';
import { GracefulWorkerHost } from '../../../common/queue/graceful-worker-host';
import { Job } from 'bullmq';
import { Queues } from '../../../common/queue/queues';
import { CriticalSmsJob } from '../application/critical-sms.service';
import { renderCriticalSms } from '../domain/sms-templates';
import { SmsSender } from '../infrastructure/sms-sender';

@Processor(Queues.NOTIFICATIONS_CRITICAL, { concurrency: 50 })
export class CriticalSmsProcessor extends GracefulWorkerHost {
  constructor(private readonly sms: SmsSender) {
    super();
  }

  async process(job: Job<CriticalSmsJob>): Promise<{ providerMessageId: string }> {
    const { to, template, locale, vars } = job.data;
    return this.sms.send({ to, body: renderCriticalSms(template, locale, vars) });
  }
}
