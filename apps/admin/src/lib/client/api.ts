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

/** Registered by <StepUpProvider>: asks for a TOTP code and resolves true once confirmed. */
export function onStepUpRequired(prompt: StepUpPrompt | null): void {
  stepUpPrompt = prompt;
}

function csrfToken(): string {
  const m = document.cookie.match(/(?:^|;\s*)(?:__Host-)?ekub_admin_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]!) : '';
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export interface CallOptions {
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  /** Sent as Idempotency-Key; reused unchanged when the call is retried after step-up. */
  idempotencyKey?: string;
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
 * Calls the staff API through the BFF (`/bff/api/v1/...`). A STEP_UP_REQUIRED answer opens the
 * TOTP dialog and repeats the call once; an ended session goes back to the sign-in page.
 */
export async function call<T = unknown>(method: string, path: string, opts: CallOptions = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (method !== 'GET') headers['x-csrf-token'] = csrfToken();
    if (opts.body !== undefined) headers['content-type'] = 'application/json';
    if (opts.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;
    const res = await fetch(`/bff${withQuery(path, opts.query)}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (res.status === 204) return null as T;
    const text = await res.text();
    const data = text ? (JSON.parse(text) as unknown) : null;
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
      window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    }
    throw new ApiError(problem);
  }
}
