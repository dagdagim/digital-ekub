/** Per-app BFF settings. Environment values are read lazily so tests can set them first. */
export interface BffOptions {
  /** Cookie stem: `admin` → `ekub_admin_rt`, `ekub_admin_at`, … */
  app: string;
  /** Environment variable that turns off Secure / `__Host-` cookies when `false` (local http only). */
  secureEnv: string;
  /** API endpoint that rotates a refresh token. */
  refreshPath: string;
  /** Whether a normalised API path (`api/v1/...`, no leading slash) may be proxied. */
  allow: (path: string) => boolean;
}

export interface CookieNames {
  access: string;
  accessExpiry: string;
  refresh: string;
  csrf: string;
}

export interface BffConfig extends BffOptions {
  apiUrl(): string;
  secure(): boolean;
  names(): CookieNames;
  /** Name for an app-specific extra cookie (e.g. the web device id), with the right prefix. */
  cookie(stem: string): string;
}

export function defineBff(options: BffOptions): BffConfig {
  const secure = () => process.env[options.secureEnv] !== 'false';
  const cookie = (stem: string) => `${secure() ? '__Host-' : ''}ekub_${options.app}_${stem}`;
  return {
    ...options,
    apiUrl: () => (process.env.API_URL ?? 'http://localhost:3000').replace(/\/+$/, ''),
    secure,
    cookie,
    names: () => ({
      access: cookie('at'),
      accessExpiry: cookie('at_exp'),
      refresh: cookie('rt'),
      csrf: cookie('csrf'),
    }),
  };
}
