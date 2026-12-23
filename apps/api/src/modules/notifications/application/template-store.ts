import { Injectable } from '@nestjs/common';
import type { Locale, NotificationChannel } from '@prisma/client';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { templateDef, textFor } from '../domain/catalog';

export interface TemplateText {
  title: string | null;
  body: string;
}

const TTL_MS = 60_000;

/**
 * Template text by (key, locale, channel, version). The code catalog is version 1 and is seeded
 * into `notification_templates`; a newer active row there changes the wording without a deploy.
 * Rows are cached for a minute per process.
 */
@Injectable()
export class TemplateStore {
  private cache = new Map<string, { at: number; value: unknown }>();

  constructor(private readonly prisma: PrismaService) {}

  async activeVersion(key: string, locale: Locale, channel: NotificationChannel): Promise<number> {
    return this.cached(`v:${key}:${locale}:${channel}`, async () => {
      const row = await this.prisma.notificationTemplate.findFirst({
        where: { key, locale, channel, isActive: true },
        orderBy: { version: 'desc' },
        select: { version: true },
      });
      return row?.version ?? 1;
    });
  }

  async text(
    key: string,
    locale: Locale,
    channel: NotificationChannel,
    version: number,
  ): Promise<TemplateText> {
    return this.cached(`t:${key}:${locale}:${channel}:${version}`, async () => {
      const row = await this.prisma.notificationTemplate.findUnique({
        where: { key_locale_channel_version: { key, locale, channel, version } },
      });
      if (row) return { title: row.title, body: row.body };
      return codeText(key, locale, channel);
    });
  }

  private async cached<T>(k: string, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(k);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;
    const value = await load();
    this.cache.set(k, { at: Date.now(), value });
    return value;
  }
}

/** The code catalog's text for one channel (SMS uses the dedicated SMS wording). */
export function codeText(key: string, locale: Locale, channel: NotificationChannel): TemplateText {
  const def = templateDef(key);
  if (!def) throw new Error(`unknown template ${key}`);
  if (channel === 'SMS') {
    if (!def.sms) throw new Error(`template ${key} has no SMS text`);
    return { title: null, body: textFor(def.sms, locale) };
  }
  return { title: textFor(def.title, locale), body: textFor(def.body, locale) };
}
