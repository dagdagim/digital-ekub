import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../config/config.service';

export interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
  /** Opens a page inside Telegram as a mini app (https only). */
  web_app?: { url: string };
}

export interface SendOptions {
  buttons?: InlineButton[][];
}

/** A photo the bot received, read back from Telegram. */
export interface DownloadedFile {
  body: Buffer;
  contentType: 'image/jpeg' | 'image/png' | null;
}

const API = 'https://api.telegram.org';
const TIMEOUT_MS = 10_000;

/**
 * The Telegram Bot API, as far as the bot needs it. The token is part of every URL, so URLs and
 * raw errors are never logged; only the method name and Telegram's description are.
 */
@Injectable()
export class TelegramApi {
  private readonly logger = new Logger('Telegram');
  private readonly token: string | undefined;
  readonly username: string | undefined;

  constructor(config: AppConfigService) {
    this.token = config.get('TELEGRAM_BOT_TOKEN');
    this.username = config.get('TELEGRAM_BOT_USERNAME');
  }

  get enabled(): boolean {
    return Boolean(this.token && this.username);
  }

  /** t.me link that opens the bot and sends /start <payload>. */
  deepLink(payload: string): string | null {
    return this.username ? `https://t.me/${this.username}?start=${encodeURIComponent(payload)}` : null;
  }

  async sendMessage(
    chatId: string,
    text: string,
    opts: SendOptions = {},
  ): Promise<{ ok: boolean; messageId?: string; blocked?: boolean }> {
    const res = await this.call<{ message_id: number }>('sendMessage', {
      chat_id: chatId,
      text: text.slice(0, 4000),
      disable_web_page_preview: true,
      ...(opts.buttons ? { reply_markup: { inline_keyboard: opts.buttons } } : {}),
    });
    if (res.ok) return { ok: true, messageId: String(res.result.message_id) };
    // 403: the person blocked the bot or deleted the chat.
    return { ok: false, blocked: res.status === 403 };
  }

  async answerCallback(callbackQueryId: string, text?: string): Promise<void> {
    await this.call('answerCallbackQuery', { callback_query_id: callbackQueryId, ...(text ? { text } : {}) });
  }

  /** Reads a file the person sent, refusing anything over `maxBytes`. */
  async download(fileId: string, maxBytes: number): Promise<DownloadedFile | null> {
    const info = await this.call<{ file_path?: string; file_size?: number }>('getFile', { file_id: fileId });
    if (!info.ok || !info.result.file_path) return null;
    if ((info.result.file_size ?? 0) > maxBytes) return null;
    const res = await fetch(`${API}/file/bot${this.token}/${info.result.file_path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => null);
    if (!res?.ok) return null;
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > maxBytes) return null;
    const contentType =
      body[0] === 0xff && body[1] === 0xd8
        ? 'image/jpeg'
        : body.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
          ? 'image/png'
          : null;
    return { body, contentType };
  }

  /** Points Telegram at the webhook (run once per deployment by scripts/telegram-webhook.cjs). */
  async setWebhook(url: string, secret: string): Promise<boolean> {
    const res = await this.call('setWebhook', {
      url,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: false,
    });
    return res.ok;
  }

  private async call<T = unknown>(
    method: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: true; result: T } | { ok: false; status: number }> {
    if (!this.token) return { ok: false, status: 0 };
    try {
      const res = await fetch(`${API}/bot${this.token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
      if (res.ok && json.ok) return { ok: true, result: json.result as T };
      this.logger.warn({ method, status: res.status, description: json.description }, 'telegram call failed');
      return { ok: false, status: res.status };
    } catch (err) {
      this.logger.warn({ method, error: (err as Error).name }, 'telegram call failed');
      return { ok: false, status: 0 };
    }
  }
}
