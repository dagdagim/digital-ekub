/** Server-only settings for the BFF. Read lazily so tests can set the environment first. */
export function apiUrl(): string {
  const url = process.env.API_URL ?? 'http://localhost:3000';
  return url.replace(/\/+$/, '');
}

/** Secure cookies with the __Host- prefix everywhere except plain-http local development. */
export function secureCookies(): boolean {
  return process.env.ADMIN_COOKIE_SECURE !== 'false';
}

export function cookieNames() {
  const prefix = secureCookies() ? '__Host-' : '';
  return {
    access: `${prefix}ekub_admin_at`,
    accessExpiry: `${prefix}ekub_admin_at_exp`,
    refresh: `${prefix}ekub_admin_rt`,
    csrf: `${prefix}ekub_admin_csrf`,
  } as const;
}
