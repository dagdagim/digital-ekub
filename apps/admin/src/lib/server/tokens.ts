import { createHash } from 'node:crypto';
import { apiUrl } from './config';

export interface Tokens {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

export class RefreshFailed extends Error {
  constructor(readonly status: number) {
    super(`refresh failed (${status})`);
  }
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** How long a rotated refresh token keeps resolving to its replacement (late parallel requests). */
const RECENT_MS = 60_000;

const inflight = new Map<string, Promise<Tokens>>();
const recent = new Map<string, { tokens: Tokens; at: number }>();

/**
 * Refresh tokens rotate on every use and the API revokes the whole session when a used token is
 * presented again. Parallel requests from one browser therefore share a single refresh: the first
 * caller performs it, concurrent callers await the same promise, and callers that still carry the
 * old cookie shortly afterwards get the new tokens instead of triggering reuse detection.
 *
 * State is per process: run the admin BFF as one replica or with session affinity.
 */
export function refreshTokens(
  refreshToken: string,
  forwarded: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
): Promise<Tokens> {
  const key = sha(refreshToken);
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > RECENT_MS) recent.delete(k);
  const done = recent.get(key);
  if (done) return Promise.resolve(done.tokens);
  const running = inflight.get(key);
  if (running) return running;

  const p = (async () => {
    const res = await fetchImpl(`${apiUrl()}/api/v1/admin/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...forwarded },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
    if (!res.ok) throw new RefreshFailed(res.status);
    const tokens = (await res.json()) as Tokens;
    recent.set(key, { tokens, at: Date.now() });
    return tokens;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Test hook. */
export function resetRefreshState(): void {
  inflight.clear();
  recent.clear();
}
