import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { TelegramAccountController, TelegramWebhookController } from './telegram.controllers';
import { TelegramService } from './telegram.service';

/** The Telegram bot: account linking, payment reminders and draw results, payment screenshots. */
@Module({
  // ContributionsService comes from the global ContributionsModule.
  imports: [FilesModule],
  controllers: [TelegramAccountController, TelegramWebhookController],
  providers: [TelegramService],
})
export class TelegramModule {}
