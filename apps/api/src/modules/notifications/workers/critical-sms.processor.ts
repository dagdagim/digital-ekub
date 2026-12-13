import { Processor } from '@nestjs/bullmq';
import { GracefulWorkerHost } from '../../../common/queue/graceful-worker-host';
import { Job } from 'bullmq';
import { Queues } from '../../../common/queue/queues';
import { CriticalSmsJob } from '../application/critical-sms.service';
import { renderCriticalSms } from '../domain/sms-templates';
import { SmsSender } from '../infrastructure/sms-sender';
import { SmsMeter } from '../application/sms-meter';

@Processor(Queues.NOTIFICATIONS_CRITICAL, { concurrency: 50 })
export class CriticalSmsProcessor extends GracefulWorkerHost {
  constructor(
    private readonly sms: SmsSender,
    private readonly meter: SmsMeter,
  ) {
    super();
  }

  async process(job: Job<CriticalSmsJob>): Promise<{ providerMessageId: string }> {
    const { to, template, locale, vars } = job.data;
    const res = await this.sms.send({ to, body: renderCriticalSms(template, locale, vars) });
    await this.meter.count();
    return res;
  }
}
