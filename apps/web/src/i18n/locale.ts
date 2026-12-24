/** The website's languages. The phone app has the same three (apps/mobile/lib/l10n). */
export const LOCALES = ['en', 'am', 'om'] as const;
export type Locale = (typeof LOCALES)[number];

/** Set by the language switch; read by the root layout so the first paint is already right. */
export const LANG_COOKIE = 'ekub-lang';

export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', am: 'አማርኛ', om: 'Afaan Oromoo' };

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/** The cookie if set, else the browser's first language we have, else English. */
export function pickLocale(cookie: string | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(cookie)) return cookie;
  for (const part of (acceptLanguage ?? '').split(',')) {
    const tag = part.split(';')[0]!.trim().toLowerCase().split('-')[0];
    if (isLocale(tag)) return tag;
  }
  return 'en';
}
