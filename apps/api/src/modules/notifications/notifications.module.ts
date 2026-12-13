import { Module } from '@nestjs/common';
import { CriticalSmsService } from './application/critical-sms.service';
import { SinkSmsSender, SmsSender } from './infrastructure/sms-sender';
import { SecurityAlertHandler } from './workers/security-alert.handler';
import { CriticalSmsProcessor } from './workers/critical-sms.processor';

/** Producer side: injectable everywhere (api + worker). */
@Module({
  providers: [CriticalSmsService, { provide: SmsSender, useClass: SinkSmsSender }],
  exports: [CriticalSmsService, SmsSender],
})
export class NotificationsModule {}

/** Consumer side: registered only in the worker process (and integration tests). */
@Module({
  imports: [NotificationsModule],
  providers: [CriticalSmsProcessor, SecurityAlertHandler],
  exports: [SecurityAlertHandler],
})
export class NotificationsWorkerModule {}
