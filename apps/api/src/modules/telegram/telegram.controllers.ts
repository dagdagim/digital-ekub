import { Body, Controller, Delete, Get, Headers, HttpCode, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeEndpoint,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { AppError } from '../../common/errors/app-error';
import { RateLimit } from '../../common/rate-limit/rate-limit';
import { AppConfigService } from '../../config/config.service';
import { Authenticated, CurrentPrincipal, Public } from '../auth/api/decorators';
import type { Principal } from '../auth/domain/principal';
import { TelegramService, TelegramUpdate } from './telegram.service';

export class TelegramStatusResponse {
  @ApiProperty({ description: 'The bot is set up on this server' }) available!: boolean;
  @ApiProperty({ nullable: true, type: String, description: 'Without @' }) botUsername!: string | null;
  @ApiProperty() linked!: boolean;
  @ApiProperty({ nullable: true, type: String, description: 'The linked Telegram username' })
  username!: string | null;
  @ApiProperty({ nullable: true, type: Date }) linkedAt!: Date | null;
}

export class TelegramLinkResponse {
  @ApiProperty({ description: 't.me link with a one-time code: open it in Telegram to link' }) url!: string;
  @ApiProperty() expiresAt!: Date;
}

/** Link the Digital Ekub Telegram bot to the account. */
@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me/telegram')
export class TelegramAccountController {
  constructor(private readonly telegram: TelegramService) {}

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: TelegramStatusResponse })
  status(@CurrentPrincipal() p: Principal): Promise<TelegramStatusResponse> {
    return this.telegram.status(p);
  }

  @Post('link')
  @Authenticated()
  @HttpCode(200)
  @RateLimit({ name: 'telegram-link-user', limit: 10, windowSeconds: 3600, by: 'user' })
  @ApiOkResponse({ type: TelegramLinkResponse })
  link(@CurrentPrincipal() p: Principal): Promise<TelegramLinkResponse> {
    return this.telegram.createLink(p);
  }

  @Delete()
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async unlink(@CurrentPrincipal() p: Principal): Promise<void> {
    await this.telegram.unlink(p);
  }
}

/** Telegram calls this for every message to the bot (set with scripts/telegram-webhook.cjs). */
@Controller('telegram')
export class TelegramWebhookController {
  private readonly secret: Buffer | null;

  constructor(
    private readonly telegram: TelegramService,
    config: AppConfigService,
  ) {
    const s = config.get('TELEGRAM_WEBHOOK_SECRET');
    this.secret = config.get('TELEGRAM_BOT_TOKEN') && s ? Buffer.from(s) : null;
  }

  @Post('webhook')
  @Public()
  @HttpCode(200)
  @ApiExcludeEndpoint()
  @RateLimit({ name: 'telegram-webhook-ip', limit: 600, windowSeconds: 60, by: 'ip' })
  async webhook(
    @Headers('x-telegram-bot-api-secret-token') given: string | undefined,
    @Body() update: TelegramUpdate,
  ): Promise<{ ok: true }> {
    const got = Buffer.from(given ?? '');
    if (!this.secret || got.length !== this.secret.length || !timingSafeEqual(got, this.secret)) {
      throw new AppError('UNAUTHENTICATED');
    }
    if (update && typeof update === 'object' && typeof update.update_id === 'number') {
      await this.telegram.handle(update);
    }
    return { ok: true };
  }
}
