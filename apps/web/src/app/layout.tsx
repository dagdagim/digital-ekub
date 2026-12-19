import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import '@digital-ekub/web-kit/styles.css';
import './globals.css';
import { fontVariables } from './fonts';

export const metadata: Metadata = {
  title: { default: 'Digital Ekub', template: '%s · Digital Ekub' },
  description: 'Run your Ekub with the people you trust: agreed rules, recorded payments, one pot in turn.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f3ee' },
    { media: '(prefers-color-scheme: dark)', color: '#111412' },
  ],
};

/** Rendered per request so every page gets a fresh CSP nonce (src/proxy.ts). */
export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="en" className={fontVariables}>
      <body data-density="comfortable">{children}</body>
    </html>
  );
}
