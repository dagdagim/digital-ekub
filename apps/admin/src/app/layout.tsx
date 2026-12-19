import type { Metadata } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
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
  return (
    <html lang="en" className={fontVariables}>
      <body data-density="compact">{children}</body>
    </html>
  );
}
