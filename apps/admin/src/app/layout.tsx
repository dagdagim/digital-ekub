import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { parseTheme, THEME_COOKIE } from '@digital-ekub/web-kit/ui';
import '@digital-ekub/web-kit/styles.css';
import './globals.css';
import { fontVariables } from './fonts';

export const metadata: Metadata = {
  title: { default: 'Digital Ekub · Admin', template: '%s · Digital Ekub admin' },
  robots: { index: false, follow: false },
};

/** Rendered per request so every page gets a fresh CSP nonce (src/proxy.ts). */
export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" className={fontVariables} data-theme={theme}>
      <body data-density="compact">{children}</body>
    </html>
  );
}
