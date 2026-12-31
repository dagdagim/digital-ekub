'use client';

import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { ApiError, call } from '@digital-ekub/web-kit/client';
import { ActionForm, Notice, Value } from '@digital-ekub/web-kit/ui';
import { fileHref } from '@/lib/file-links';
import { actionLabel, allowed, operation, type Operation } from '@/lib/operations';
import { QUEUES, queueQuery, type Queue } from '@/lib/queues';
import type { Section } from '@/lib/sections';
import { ACTIONS } from '@/lib/words';
import { useMe } from './Providers';

export type Row = Record<string, unknown>;

/** Page responses are `{ data, page }`; a few endpoints return a bare array or `{ items }`. */
export function rowsOf(res: unknown): Row[] {
  if (Array.isArray(res)) return res as Row[];
  if (res && typeof res === 'object') {
    const r = res as { data?: unknown; items?: unknown };
    if (Array.isArray(r.data)) return r.data as Row[];
    if (Array.isArray(r.items)) return r.items as Row[];
  }
  return [];
}

export function nextCursorOf(res: unknown): string | null {
  const page = (res as { page?: { nextCursor?: string | null } } | null)?.page;
  return page?.nextCursor ?? null;
}

/** Copies the section's nested values up to the row, so they can be table columns. */
export function withNested(section: Section, row: Row): Row {
  if (!section.nested) return row;
  const lifted = Object.entries(section.nested).map(([column, path]) => [
    column,
    path.split('.').reduce<unknown>((v, key) => (v as Row | null | undefined)?.[key], row),
  ]);
  return { ...row, ...(Object.fromEntries(lifted) as Row) };
}

export function ErrorBox({ error }: { error: unknown }) {
  if (error instanceof ApiError) {
    return (
      <Notice tone="bad" role="alert" title="This did not work">
        {error.problem.detail ?? error.problem.title}
      </Notice>
    );
  }
  return (
    <Notice tone="bad" role="alert">
      {error instanceof Error ? error.message : 'Something went wrong'}
    </Notice>
  );
}

export function Denied({ op }: { op: Operation }) {
  return (
    <Notice tone="warn" title="Your role cannot open this page">
      Ask a main administrator for the right <span className="mono">{op.permissions.join(', ')}</span>.
    </Notice>
  );
}

const keyOf = (op: Operation) => `${op.method} ${op.path}`;
export const lastSegment = (op: Operation) => op.path.split('/').pop() ?? '';

/** Whether the record is in a state in which the action works. */
export function worksNow(section: Section, op: Operation, record: Row | undefined): boolean {
  const rule = section.when?.[lastSegment(op)];
  return !rule || !record || rule(record);
}

/** One staff action, named and explained in plain words. */
export function StaffAction({
  op,
  params,
  initial,
  prefill,
}: {
  op: Operation;
  params?: Record<string, string>;
  initial?: Row;
  prefill?: Record<string, string>;
}) {
  const copy = ACTIONS[keyOf(op)];
  return (
    <ActionForm
      op={op}
      params={params}
      initial={initial}
      prefill={prefill}
      label={copy?.label ?? actionLabel(op)}
      primary={copy?.primary}
      instant={copy?.instant}
      doneText={copy?.done ?? 'Done.'}
      copy={copy}
      showResult={false}
      renderResult={(res) => <ResultLink op={op} result={res} />}
    />
  );
}

/**
 * What the action answered. A look-up shows its answer; a short-lived file link opens through
 * this portal; an action that made a record links to it.
 */
function ResultLink({ op, result }: { op: Operation; result: unknown }) {
  if (op.method === 'GET') {
    const url = (result as { url?: unknown } | null)?.url;
    if (typeof url === 'string') {
      return (
        <p>
          <a href={fileHref(url)} target="_blank" rel="noopener noreferrer">
            Open it
          </a>{' '}
          <span className="muted">(the link works for a short time)</span>
        </p>
      );
    }
    return result == null ? null : <Value value={result} />;
  }
  const token = (result as { token?: unknown } | null)?.token;
  if (op.path.endsWith('/staff/invitations') && typeof token === 'string')
    return <InviteLink token={token} />;
  const id = (result as { id?: string } | null)?.id;
  const made = !op.path.includes('{') && op.method === 'POST' && id;
  const page =
    made && op.path.endsWith('/reports')
      ? 'reports'
      : made && op.path.endsWith('/refunds')
        ? 'refunds'
        : null;
  return page ? (
    <p>
      <a href={`/${page}/${id}`}>Open it</a>
    </p>
  ) : null;
}

/**
 * The one-time staff invitation link, shown once. The token sits after `#`, so it never reaches
 * a server log when the person opens the link.
 */
function InviteLink({ token }: { token: string }) {
  const link = `${window.location.origin}/invite#${token}`;
  const [copied, setCopied] = useState(false);
  return (
    <div className="invite-link">
      <input readOnly value={link} aria-label="Invitation link" onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(link).then(() => setCopied(true));
        }}
      >
        {copied ? 'Copied' : 'Copy the link'}
      </button>
    </div>
  );
}

export interface QueueState extends Queue {
  rows: Row[];
  count: number;
  more: boolean;
  state: 'loading' | 'error' | 'clear' | 'waiting';
}

/** Every queue this person may work on. The home page and the menu share the same requests. */
export function useQueues(): QueueState[] {
  const { permissions } = useMe();
  const mine = QUEUES.filter(
    (q) => allowed(operation(q.op), permissions) && (!q.needs || permissions.has(q.needs)),
  );
  const results = useQueries({
    queries: mine.map((q) => ({
      queryKey: ['queue', q.op, q.query],
      queryFn: () => call('GET', operation(q.op).path, { query: queueQuery(q, operation(q.op).paginated) }),
      refetchInterval: 60_000,
    })),
  });
  return mine.map((q, i) => {
    const r = results[i]!;
    const rows = rowsOf(r.data);
    return {
      ...q,
      rows,
      count: rows.length,
      more: nextCursorOf(r.data) !== null,
      state: r.isError ? 'error' : r.isPending ? 'loading' : rows.length > 0 ? 'waiting' : 'clear',
    };
  });
}
