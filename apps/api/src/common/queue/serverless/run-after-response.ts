/**
 * Keeps a task running after the HTTP response is sent. On Vercel, functions are frozen once the
 * response ends unless the task is registered with the request context's waitUntil; this reads
 * that context the same way @vercel/functions does. Elsewhere the promise simply runs on.
 */
const REQUEST_CONTEXT = Symbol.for('@vercel/request-context');

interface RequestContext {
  waitUntil?: (task: Promise<unknown>) => void;
}

export function runAfterResponse(task: Promise<unknown>): void {
  const holder = (globalThis as Record<symbol, { get?: () => RequestContext | undefined } | undefined>)[
    REQUEST_CONTEXT
  ];
  holder?.get?.()?.waitUntil?.(task);
}
