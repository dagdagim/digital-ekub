'use client';

import { LOCALE_NAMES, LOCALES } from './locale';
import { setLocale, useLocale, useT } from './I18n';

/** English, Amharic or Afaan Oromo for the website; each name is written in its own language. */
export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  return (
    <div className={`lang-switch ${className ?? ''}`} role="group" aria-label={t('Language')}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === locale}
          className={l === locale ? 'on' : undefined}
          onClick={() => l !== locale && setLocale(l)}
        >
          {LOCALE_NAMES[l]}
        </button>
      ))}
    </div>
  );
}
