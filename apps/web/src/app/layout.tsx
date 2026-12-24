import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { parseTheme, THEME_COOKIE } from '@digital-ekub/web-kit/ui';
import '@digital-ekub/web-kit/styles.css';
import './globals.css';
import { fontVariables } from './fonts';
import { TelegramMiniApp } from '@/components/TelegramMiniApp';
import { I18nProvider } from '@/i18n/I18n';
import { LANG_COOKIE, pickLocale } from '@/i18n/locale';

export const metadata: Metadata = {
  title: { default: 'Digital Ekub', template: '%s · Digital Ekub' },
  description: 'Run your Ekub with the people you trust: agreed rules, recorded payments, one pot in turn.',
};

const CANVAS = { light: '#f1f2f4', dark: '#121317' };

/** The browser bar matches the chosen theme (light unless the customer picked otherwise). */
export async function generateViewport(): Promise<Viewport> {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  if (theme !== 'system') return { themeColor: CANVAS[theme] };
  return {
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: CANVAS.light },
      { media: '(prefers-color-scheme: dark)', color: CANVAS.dark },
    ],
  };
}

/** Rendered per request so every page gets a fresh CSP nonce (src/proxy.ts). */
export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const locale = pickLocale(jar.get(LANG_COOKIE)?.value, (await headers()).get('accept-language'));
  return (
    <html lang={locale} className={fontVariables} data-theme={theme}>
      <body data-density="comfortable">
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <TelegramMiniApp />
      </body>
    </html>
  );
}
