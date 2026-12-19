import { Fraunces, IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans_Ethiopic } from 'next/font/google';

/**
 * The type pairing of Digital Ekub (packages/web-kit/src/styles/tokens.css): Fraunces for display,
 * IBM Plex Sans for the interface and figures, IBM Plex Mono for codes, Noto Sans Ethiopic for
 * Amharic. next/font downloads them at build time and serves them from this app (font-src 'self').
 */
export const sans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--ff-sans',
  display: 'swap',
});
export const display = Fraunces({
  subsets: ['latin'],
  axes: ['SOFT', 'opsz'],
  variable: '--ff-display',
  display: 'swap',
});
export const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--ff-mono',
  display: 'swap',
});
export const ethiopic = Noto_Sans_Ethiopic({
  subsets: ['ethiopic'],
  weight: ['400', '600'],
  variable: '--ff-ethiopic',
  display: 'swap',
  preload: false,
});

export const fontVariables = [sans.variable, display.variable, mono.variable, ethiopic.variable].join(' ');
