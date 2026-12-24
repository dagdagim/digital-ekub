'use client';

import { useEffect } from 'react';

const SCRIPT = 'https://telegram.org/js/telegram-web-app.js';
const FLAG = 'tg-mini-app';

interface TelegramWebApp {
  ready(): void;
  expand(): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
}

/**
 * Opened from the @digitalekubot menu button, the website runs as a Telegram mini app. Telegram
 * says so in the address (#tgWebAppData=… on the first page) or with its in-app bridge; only then
 * is Telegram's script loaded (CSP 'strict-dynamic' trusts it because our nonce'd code adds it),
 * and the page asks for the full height with Telegram's bar in our colours. Elsewhere nothing
 * is loaded.
 */
export function TelegramMiniApp() {
  useEffect(() => {
    const w = window as unknown as { TelegramWebviewProxy?: unknown; Telegram?: { WebApp?: TelegramWebApp } };
    let inTelegram = /tgWebApp(Data|Platform)=/.test(window.location.hash) || 'TelegramWebviewProxy' in w;
    try {
      if (inTelegram) sessionStorage.setItem(FLAG, '1');
      else inTelegram = sessionStorage.getItem(FLAG) === '1';
    } catch {
      // Storage refused (private mode): the address alone decides.
    }
    if (!inTelegram) return;
    document.documentElement.dataset.telegram = 'true';
    const start = () => {
      const app = w.Telegram?.WebApp;
      if (!app) return;
      app.ready();
      app.expand();
      const canvas = getComputedStyle(document.body).backgroundColor;
      const hex = toHex(canvas);
      if (hex) {
        app.setHeaderColor?.(hex);
        app.setBackgroundColor?.(hex);
      }
    };
    if (w.Telegram?.WebApp) return start();
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = start;
    document.head.appendChild(s);
  }, []);
  return null;
}

/** "rgb(241, 242, 244)" → "#f1f2f4"; anything else → null. */
export function toHex(rgb: string): string | null {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb);
  if (!m) return null;
  return `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
}
