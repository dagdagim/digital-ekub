import { Archivo, IBM_Plex_Mono, Noto_Sans_Ethiopic } from 'next/font/google';

/**
 * The type of Digital Ekub (packages/web-kit/src/styles/tokens.css). Archivo is one variable
 * family with a width axis: set wide and heavy for names and amounts, normal for the interface.
 * IBM Plex Mono is for codes, Noto Sans Ethiopic for Amharic. next/font downloads them at build
 * time and serves them from this app (font-src 'self').
 */
export const sans = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--ff-sans',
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
  variable: '--ff-ethiopic',
  display: 'swap',
  preload: false,
});

export const fontVariables = [sans.variable, mono.variable, ethiopic.variable].join(' ');
