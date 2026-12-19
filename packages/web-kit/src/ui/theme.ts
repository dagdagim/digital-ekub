/** The customer app's theme: shared by the server (reads the cookie) and the switch. */
export type Theme = 'light' | 'dark' | 'system';

/** Cookie the server reads to render `<html data-theme>`, so the page never flashes. */
export const THEME_COOKIE = 'ekub-theme';

/** Light unless dark or "follow the device" was chosen. */
export function parseTheme(v: string | undefined | null): Theme {
  return v === 'dark' || v === 'system' ? v : 'light';
}
