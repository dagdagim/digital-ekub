import { Injectable, Logger } from '@nestjs/common';
import { Prisma, type Locale, type TelegramLink } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { Money } from '../../common/money/money';
import { PrismaService } from '../../common/persistence/prisma.service';
import { randomToken, sha256Hex } from '../../common/security/crypto';
import { AppConfigService } from '../../config/config.service';
import { AuditService } from '../audit/audit.service';
import type { Principal } from '../auth/domain/principal';
import { PAYABLE } from '../contributions/application/obligations';
import { ContributionsService } from '../contributions/application/contributions.service';
import { displayNameOf } from '../ekub/application/group-access';
import { FilesService } from '../files/application/files.service';
import { formatDate } from '../notifications/domain/schedule';
import { TelegramApi, type SendOptions } from '../notifications/infrastructure/telegram-api';
import { say } from './telegram-texts';

/** A one-time link code is good for this long. */
export const LINK_CODE_TTL_MS = 15 * 60_000;
/** A half-sent payment screenshot waits this long for the next tap. */
const STATE_TTL_MS = 30 * 60_000;
/** Screenshots up to this size are read from Telegram. */
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
/** How people can say they sent the money, as buttons. */
const METHODS = ['TELEBIRR', 'CBE_BIRR', 'MPESA_ET', 'BANK:CBE'] as const;
const METHOD_LABEL: Record<(typeof METHODS)[number], string> = {
  TELEBIRR: 'telebirr',
  CBE_BIRR: 'CBE Birr',
  MPESA_ET: 'M-Pesa',
  'BANK:CBE': '',
};

/** The parts of a Telegram update the bot reads. */
export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    date: number;
    chat: { id: number; type: string };
    from?: { id: number; username?: string; language_code?: string };
    text?: string;
    photo?: Array<{ file_id: string; file_size?: number; width: number; height: number }>;
    document?: { file_id: string; mime_type?: string; file_size?: number };
  };
  callback_query?: {
    id: string;
    data?: string;
    from: { id: number; username?: string };
    message?: { chat: { id: number; type: string } };
  };
}

type BotState =
  | { step: 'PICK_PAYMENT'; fileId: string; paidAt: string; at: number }
  | { step: 'PICK_METHOD'; fileId: string; paidAt: string; obligationId: string; at: number };

/**
 * The Telegram bot: linking with a one-time code from the app, what is due, and payment
 * screenshots that go into the same confirmation flow as a payment reported in the app.
 * Reminders and draw results reach linked people through the TELEGRAM notification channel.
 */
@Injectable()
export class TelegramService {
  private readonly logger = new Logger('TelegramBot');

  constructor(
    private readonly prisma: PrismaService,
    private readonly api: TelegramApi,
    private readonly files: FilesService,
    private readonly contributions: ContributionsService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  // ------------------------------------------------------------------------- the app's side

  async status(principal: Principal) {
    const link = await this.prisma.telegramLink.findUnique({ where: { userId: principal.userId } });
    return {
      available: this.api.enabled,
      botUsername: this.api.username ?? null,
      linked: Boolean(link),
      username: link?.username ?? null,
      linkedAt: link?.linkedAt ?? null,
    };
  }

  /** A one-time code inside a t.me link: opening it in Telegram links that chat to this account. */
  async createLink(principal: Principal) {
    if (!this.api.enabled) throw new AppError('TELEGRAM_NOT_AVAILABLE');
    const code = randomToken(24);
    const expiresAt = new Date(Date.now() + LINK_CODE_TTL_MS);
    await this.prisma.telegramLinkCode.create({
      data: { userId: principal.userId, codeHash: sha256Hex(code), expiresAt },
    });
    return { url: this.api.deepLink(code)!, expiresAt };
  }

  async unlink(principal: Principal) {
    const link = await this.prisma.telegramLink.findUnique({ where: { userId: principal.userId } });
    if (!link) return;
    await this.prisma.telegramLink.delete({ where: { id: link.id } });
    await this.audit.recordStandalone({
      actorType: 'CUSTOMER',
      actorId: principal.userId,
      action: 'telegram.unlinked',
      resourceType: 'user',
      resourceId: principal.userId,
      outcome: 'SUCCESS',
    });
    await this.api.sendMessage(link.chatId, say(await this.localeOf(principal.userId), 'unlinked'));
  }

  // ------------------------------------------------------------------------- the bot's side

  /** One update from Telegram. Never throws: Telegram would only send it again. */
  async handle(update: TelegramUpdate): Promise<void> {
    try {
      if (update.callback_query) await this.onCallback(update.callback_query);
      else if (update.message) await this.onMessage(update.message);
    } catch (err) {
      this.logger.error(
        { updateId: update.update_id, err: (err as Error).message },
        'telegram update failed',
      );
    }
  }

  private async onMessage(m: NonNullable<TelegramUpdate['message']>): Promise<void> {
    // Private chats only: a group chat would show people's payments to everyone in it.
    if (m.chat.type !== 'private') return;
    const chatId = String(m.chat.id);
    const link = await this.prisma.telegramLink.findUnique({ where: { chatId } });
    const locale = link ? await this.localeOf(link.userId) : guessLocale(m.from?.language_code);
    const text = m.text?.trim() ?? '';

    if (text.startsWith('/start')) {
      const code = text.slice('/start'.length).trim();
      if (!code) return this.reply(chatId, say(locale, link ? 'help' : 'welcome'), this.openApp(locale));
      return this.linkChat(chatId, m.from?.username ?? null, code, link, locale);
    }
    if (!link) return this.reply(chatId, say(locale, 'notLinked'));
    if (text === '/unlink' || text === '/stop') {
      await this.prisma.telegramLink.delete({ where: { id: link.id } });
      await this.audit.recordStandalone({
        actorType: 'CUSTOMER',
        actorId: link.userId,
        action: 'telegram.unlinked',
        resourceType: 'user',
        resourceId: link.userId,
        outcome: 'SUCCESS',
      });
      return this.reply(chatId, say(locale, 'unlinked'));
    }
    if (text === '/next' || text === '/due') return this.sendDue(link, locale);

    const photo = m.photo?.length ? m.photo[m.photo.length - 1]!.file_id : null;
    const image =
      m.document && /^image\/(jpeg|png)$/.test(m.document.mime_type ?? '') ? m.document.file_id : null;
    if (photo || image) return this.onScreenshot(link, locale, (photo ?? image)!, new Date(m.date * 1000));
    return this.reply(chatId, say(locale, 'help'), this.openApp(locale));
  }

  private async linkChat(
    chatId: string,
    username: string | null,
    code: string,
    existing: TelegramLink | null,
    locale: Locale,
  ): Promise<void> {
    const now = new Date();
    const row = await this.prisma.telegramLinkCode.findUnique({ where: { codeHash: sha256Hex(code) } });
    if (!row || row.usedAt || row.expiresAt <= now) return this.reply(chatId, say(locale, 'codeInvalid'));
    if (existing && existing.userId !== row.userId) return this.reply(chatId, say(locale, 'chatTaken'));
    const claimed = await this.prisma.telegramLinkCode.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return this.reply(chatId, say(locale, 'codeInvalid'));
    await this.prisma.inTransaction(async (tx) => {
      // One chat per account and one account per chat: linking again moves the account here.
      await tx.telegramLink.deleteMany({ where: { userId: row.userId } });
      await tx.telegramLink.create({
        data: { userId: row.userId, chatId, username: username?.slice(0, 64) ?? null },
      });
      await this.audit.record(tx, {
        actorType: 'CUSTOMER',
        actorId: row.userId,
        action: 'telegram.linked',
        resourceType: 'user',
        resourceId: row.userId,
        outcome: 'SUCCESS',
        changes: { username: username ?? null },
      });
    });
    const profile = await this.prisma.userProfile.findUnique({ where: { userId: row.userId } });
    const userLocale = await this.localeOf(row.userId);
    await this.reply(chatId, say(userLocale, 'linked', { name: displayNameOf(profile) }));
  }

  private async sendDue(link: TelegramLink, locale: Locale): Promise<void> {
    const due = await this.payable(link.userId);
    if (!due.length) return this.reply(link.chatId, say(locale, 'nothingDue'));
    const lines = due.map((o) =>
      say(locale, 'dueLine', {
        group: o.group.name,
        round: String(o.round.roundNumber),
        amount: formatMoney(o.amountDue + o.lateFeeDue),
        date: formatDate(o.dueAt, locale),
      }),
    );
    await this.reply(link.chatId, [say(locale, 'dueHeader'), ...lines].join('\n'));
  }

  /** A screenshot: kept as the member's evidence file, then "which payment?" and "how sent?". */
  private async onScreenshot(link: TelegramLink, locale: Locale, telegramFileId: string, paidAt: Date) {
    const due = await this.payable(link.userId);
    if (!due.length) return this.reply(link.chatId, say(locale, 'nothingDue'));
    const file = await this.api.download(
      telegramFileId,
      Math.min(MAX_PHOTO_BYTES, this.config.get('FILE_MAX_BYTES')),
    );
    if (!file?.contentType) return this.reply(link.chatId, say(locale, 'photoRejected'));
    const stored = await this.files.ingestForUser(
      link.userId,
      'ATTESTATION_EVIDENCE',
      file.body,
      file.contentType,
    );
    if (stored.scanStatus !== 'CLEAN') return this.reply(link.chatId, say(locale, 'photoRejected'));
    const base = { fileId: stored.id, paidAt: paidAt.toISOString(), at: Date.now() };
    if (due.length === 1) {
      await this.setState(link, { step: 'PICK_METHOD', obligationId: due[0]!.id, ...base });
      return this.askMethod(link.chatId, locale);
    }
    await this.setState(link, { step: 'PICK_PAYMENT', ...base });
    await this.api.sendMessage(link.chatId, say(locale, 'pickPayment'), {
      buttons: due.slice(0, 8).map((o) => [
        {
          text: `${o.group.name} · ${formatMoney(o.amountDue + o.lateFeeDue)}`.slice(0, 60),
          callback_data: `p:${o.id}`,
        },
      ]),
    });
  }

  private async onCallback(q: NonNullable<TelegramUpdate['callback_query']>): Promise<void> {
    await this.api.answerCallback(q.id);
    if (q.message?.chat.type !== 'private') return;
    const chatId = String(q.message.chat.id);
    const link = await this.prisma.telegramLink.findUnique({ where: { chatId } });
    if (!link) return this.reply(chatId, say(guessLocale(undefined), 'notLinked'));
    const locale = await this.localeOf(link.userId);
    const state = link.state as BotState | null;
    if (!state || Date.now() - state.at > STATE_TTL_MS) {
      await this.setState(link, null);
      return this.reply(chatId, say(locale, 'expired'));
    }
    const data = q.data ?? '';
    if (state.step === 'PICK_PAYMENT' && data.startsWith('p:')) {
      const obligationId = data.slice(2);
      if (!(await this.payable(link.userId)).some((o) => o.id === obligationId))
        return this.reply(chatId, say(locale, 'failed', { reason: say(locale, 'notPayable') }));
      await this.setState(link, { ...state, step: 'PICK_METHOD', obligationId });
      return this.askMethod(chatId, locale);
    }
    if (state.step === 'PICK_METHOD' && data.startsWith('m:')) {
      const method = data.slice(2) as (typeof METHODS)[number];
      if (!METHODS.includes(method)) return;
      await this.setState(link, null);
      return this.record(link, locale, state.obligationId, state.fileId, method, new Date(state.paidAt));
    }
  }

  private async askMethod(chatId: string, locale: Locale): Promise<void> {
    await this.api.sendMessage(chatId, say(locale, 'pickMethod'), {
      buttons: [
        METHODS.slice(0, 3).map((m) => ({ text: METHOD_LABEL[m], callback_data: `m:${m}` })),
        [{ text: say(locale, 'bank'), callback_data: 'm:BANK:CBE' }],
      ],
    });
  }

  /** The same step as "I paid" in the app: the receiver is asked to confirm it. */
  private async record(
    link: TelegramLink,
    locale: Locale,
    obligationId: string,
    fileId: string,
    providerCode: string,
    paidAt: Date,
  ): Promise<void> {
    const ob = await this.prisma.contributionObligation.findUnique({
      where: { id: obligationId },
      include: { group: { select: { name: true } } },
    });
    if (!ob) return this.reply(link.chatId, say(locale, 'failed', { reason: say(locale, 'notPayable') }));
    const total = ob.amountDue + ob.lateFeeDue;
    const principal: Principal = {
      userId: link.userId,
      sessionId: `telegram:${link.id}`,
      kind: 'CUSTOMER',
      audience: 'APP',
    };
    try {
      await this.contributions.recordOffPlatform(
        principal,
        obligationId,
        { providerCode, amount: Money.ofSantim(total).toDecimalString(), paidAt, evidenceFileId: fileId },
        { ip: null, userAgent: 'telegram-bot', requestId: null },
      );
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      const reason =
        err.code === 'SCREENSHOT_ALREADY_USED' || err.code === 'TRANSACTION_ID_ALREADY_USED'
          ? say(locale, 'proofUsed')
          : [
                'OBLIGATION_NOT_PAYABLE',
                'OBLIGATION_ALREADY_SETTLED',
                'SETTLEMENT_ALREADY_PENDING',
                'NOT_FOUND',
              ].includes(err.code)
            ? say(locale, 'notPayable')
            : (err.detail ?? say(locale, 'other'));
      return this.reply(link.chatId, say(locale, 'failed', { reason }));
    }
    await this.reply(
      link.chatId,
      say(locale, 'recorded', { group: ob.group.name, amount: formatMoney(total) }),
    );
  }

  // ------------------------------------------------------------------------- helpers

  /** Contributions the member can report now (TRACKING Ekubs only), soonest first. */
  private async payable(userId: string) {
    return this.prisma.contributionObligation.findMany({
      where: {
        status: { in: PAYABLE },
        membership: { userId },
        group: { status: 'ACTIVE', operatingMode: 'TRACKING' },
      },
      include: { group: { select: { name: true } }, round: { select: { roundNumber: true } } },
      orderBy: { dueAt: 'asc' },
      take: 20,
    });
  }

  private async setState(link: TelegramLink, state: BotState | null): Promise<void> {
    await this.prisma.telegramLink.update({
      where: { id: link.id },
      data: { state: state === null ? Prisma.DbNull : (state as object) },
    });
    (link as { state: unknown }).state = state;
  }

  private async reply(chatId: string, text: string, opts: SendOptions = {}): Promise<void> {
    await this.api.sendMessage(chatId, text, opts);
  }

  /** A button that opens the website inside Telegram (a mini app); Telegram needs https. */
  private openApp(locale: Locale): SendOptions {
    const url = this.config.get('APP_PUBLIC_URL');
    if (!url.startsWith('https://')) return {};
    return { buttons: [[{ text: say(locale, 'openApp'), web_app: { url } }]] };
  }

  private async localeOf(userId: string): Promise<Locale> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { preferredLocale: true } });
    return u?.preferredLocale ?? 'am';
  }
}

function guessLocale(code: string | undefined): Locale {
  return code === 'en' ? 'en' : code === 'om' ? 'om' : 'am';
}

function formatMoney(santim: bigint): string {
  const [whole, frac] = Money.ofSantim(santim).toDecimalString().split('.');
  return `${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac} ETB`;
}
