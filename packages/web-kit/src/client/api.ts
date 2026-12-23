'use client';

/** RFC 9457 problem from the API (or the BFF), with the API's stable error code. */
export interface Problem {
  status: number;
  code: string;
  title: string;
  detail?: string;
  errors?: Array<{ field: string; code: string; message?: string }>;
  [k: string]: unknown;
}

export class ApiError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.detail ?? problem.title);
  }
}

type StepUpPrompt = () => Promise<boolean>;
let stepUpPrompt: StepUpPrompt | null = null;

/** Registered by <StepUpProvider>: asks for a code (TOTP or PIN) and resolves true once confirmed. */
export function onStepUpRequired(prompt: StepUpPrompt | null): void {
  stepUpPrompt = prompt;
}

let settings = { app: 'admin', loginPath: '/login' };

/** Called once by the app: which BFF cookies to read and where an ended session goes. */
export function configureClient(next: { app: string; loginPath: string }): void {
  settings = next;
}

function csrfToken(): string {
  const name = `ekub_${settings.app}_csrf=`;
  for (const part of document.cookie.split(';')) {
    const c = part.trim().replace(/^__Host-/, '');
    if (c.startsWith(name)) return decodeURIComponent(c.slice(name.length));
  }
  return '';
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export interface CallOptions {
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  /** Sent as Idempotency-Key; reused unchanged when the call is retried after step-up. */
  idempotencyKey?: string;
  /** Sent as If-Match (the ETag last read) for optimistic locking. */
  ifMatch?: string;
}

export function withQuery(path: string, query?: CallOptions['query']): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

const SESSION_ENDED = new Set([
  'UNAUTHENTICATED',
  'SESSION_REVOKED',
  'REFRESH_TOKEN_INVALID',
  'SESSION_EXPIRED',
]);

/**
 * Calls the API through the BFF (`/bff/api/v1/...`). A STEP_UP_REQUIRED answer opens the
 * step-up dialog and repeats the call once; an ended session goes back to the sign-in page.
 */
/**
 * The relative a customer is acting for (proxies). Held in memory only: a reload or a new tab is
 * the customer's own account again, and nothing about it is stored in the browser.
 */
export interface ActingFor {
  userId: string;
  name: string;
}
let acting: ActingFor | null = null;
const actingListeners = new Set<() => void>();

export function actingFor(): ActingFor | null {
  return acting;
}

/** Start (or, with null, stop) acting for a relative; every call then carries X-On-Behalf-Of. */
export function setActingFor(who: ActingFor | null): void {
  acting = who && /^[0-9a-f-]{36}$/i.test(who.userId) ? who : null;
  for (const l of actingListeners) l();
}

/** For useSyncExternalStore: re-render when the customer starts or stops acting for someone. */
export function onActingForChange(listener: () => void): () => void {
  actingListeners.add(listener);
  return () => actingListeners.delete(listener);
}

export async function call<T = unknown>(method: string, path: string, opts: CallOptions = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const headers: Record<string, string> = { accept: 'application/json' };
    // Sign-in steps (the PIN step-up, sign-out) are always the customer's own.
    if (acting && !/^\/(api\/v1\/)?auth\//.test(path)) headers['x-on-behalf-of'] = acting.userId;
    if (method !== 'GET') headers['x-csrf-token'] = csrfToken();
    if (opts.body !== undefined) headers['content-type'] = 'application/json';
    if (opts.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;
    if (opts.ifMatch) headers['if-match'] = opts.ifMatch;
    const res = await fetch(`/bff${withQuery(path, opts.query)}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (res.status === 204) return null as T;
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? (JSON.parse(text) as unknown) : null;
    } catch {
      data = { detail: text.slice(0, 200) };
    }
    if (res.ok) return data as T;
    const problem = {
      status: res.status,
      code: 'UNKNOWN',
      title: res.statusText,
      ...(data as object),
    } as Problem;
    if (problem.code === 'STEP_UP_REQUIRED' && attempt === 0 && stepUpPrompt) {
      if (await stepUpPrompt()) continue;
    }
    if (res.status === 401 && SESSION_ENDED.has(problem.code)) {
      window.location.assign(`${settings.loginPath}?next=${encodeURIComponent(window.location.pathname)}`);
    }
    throw new ApiError(problem);
  }
}
