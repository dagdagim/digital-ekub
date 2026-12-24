'use client';

import { createContext, useCallback, useContext, type ReactNode } from 'react';
import { LANG_COOKIE, type Locale } from './locale';
import { translate, type Vars } from './translate';

const LocaleContext = createContext<Locale>('en');

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export type T = (text: string, vars?: Vars) => string;

/** t('My Ekubs'), t('Organised by {name}', { name }). */
export function useT(): T {
  const locale = useLocale();
  return useCallback((text: string, vars?: Vars) => translate(locale, text, vars), [locale]);
}

/** Switches language: the cookie for the server's first paint, then a full reload. */
export function setLocale(locale: Locale): void {
  document.cookie = `${LANG_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
  window.location.reload();
}
