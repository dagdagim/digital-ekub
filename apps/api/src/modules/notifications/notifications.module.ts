import { Global, Module } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CACHE } from '../../common/redis/redis.module';
import { AppConfigService } from '../../config/config.service';
import { ChatEvents } from '../ekub/application/chat-events';
import { NotificationsController } from './api/notifications.controller';
import { CriticalSmsService } from './application/critical-sms.service';
import { NotificationsService } from './application/notifications.service';
import { ReminderPlanner } from './application/reminder-planner';
import { SmsMeter } from './application/sms-meter';
import { TelegramApi } from './infrastructure/telegram-api';
import { TemplateStore } from './application/template-store';
import { FcmPushSender, PushSender, SinkPushSender } from './infrastructure/push-sender';
import { HttpSmsSender, SinkSmsSender, SmshubSmsSender, SmsSender } from './infrastructure/sms-sender';
import { CriticalSmsProcessor } from './workers/critical-sms.processor';
import { NotificationDeliveryProcessor } from './workers/delivery.processor';
import { NotificationEventsProcessor } from './workers/notification-events.processor';
import { SecurityAlertHandler } from './workers/security-alert.handler';

const smsSender = {
  provide: SmsSender,
  inject: [AppConfigService, REDIS_CACHE],
  useFactory: (config: AppConfigService, redis: Redis): SmsSender =>
    config.get('SMS_PROVIDER') === 'smshub'
      ? new SmshubSmsSender(config)
      : config.get('SMS_PROVIDER') === 'http'
        ? new HttpSmsSender(config)
        : new SinkSmsSender(redis),
};

const pushSender = {
  provide: PushSender,
  inject: [AppConfigService, REDIS_CACHE],
  useFactory: (config: AppConfigService, redis: Redis): PushSender =>
    config.get('PUSH_PROVIDER') === 'fcm' ? new FcmPushSender(config) : new SinkPushSender(redis),
};

const SHARED = [
  CriticalSmsService,
  NotificationsService,
  TemplateStore,
  SmsMeter,
  ReminderPlanner,
  TelegramApi,
];

/** Producer side and customer API: injectable everywhere (api + worker). */
/** Global: operations (SMS volume) and every domain that notifies use these services. */
@Global()
@Module({
  controllers: [NotificationsController],
  providers: [...SHARED, smsSender, pushSender],
  exports: [...SHARED, SmsSender, PushSender],
})
export class NotificationsModule {}

/** Consumer side: registered only in the worker process (and integration tests). */
@Module({
  imports: [NotificationsModule],
  providers: [
    CriticalSmsProcessor,
    SecurityAlertHandler,
    ChatEvents,
    NotificationEventsProcessor,
    NotificationDeliveryProcessor,
  ],
  exports: [SecurityAlertHandler, NotificationEventsProcessor],
})
export class NotificationsWorkerModule {}
