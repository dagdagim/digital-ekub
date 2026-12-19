import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { parseTheme, THEME_COOKIE } from '@digital-ekub/web-kit/ui';
import '@digital-ekub/web-kit/styles.css';
import './globals.css';
import { fontVariables } from './fonts';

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
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" className={fontVariables} data-theme={theme}>
      <body data-density="comfortable">{children}</body>
    </html>
  );
}
