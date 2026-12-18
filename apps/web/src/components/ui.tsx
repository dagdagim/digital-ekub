'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionForm, Scalar, Value } from '@digital-ekub/web-kit/ui';
import { labelOf } from '@digital-ekub/web-kit/forms';
import { errorText } from '@/lib/api';
import { op } from '@/lib/operations';

export function PageHead({
  title,
  sub,
  back,
}: {
  title: ReactNode;
  sub?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <header className="page-head">
      {back && (
        <Link href={back.href} className="muted">
          ← {back.label}
        </Link>
      )}
      <h1>{title}</h1>
      {sub && <p className="muted">{sub}</p>}
    </header>
  );
}

export function Card({
  title,
  children,
  actions,
}: {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="card">
      {(title || actions) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Loading, error and empty states for one query, then the content. */
export function Async<T>({
  q,
  empty,
  children,
}: {
  q: { isPending: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  empty?: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  if (q.isPending) return <p className="muted">Loading…</p>;
  if (q.isError) {
    return (
      <div className="error" role="alert">
        {errorText(q.error)}{' '}
        <button className="link" onClick={() => q.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  const data = q.data as T;
  if (empty?.(data)) return <p className="muted">Nothing here yet.</p>;
  return <>{children(data)}</>;
}

/** A table of records; `href` makes each row open a page. */
export function Rows<R extends object>({
  rows,
  columns,
  href,
}: {
  rows: R[];
  columns: Array<keyof R & string>;
  href?: (row: R) => string;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{labelOf(c)}</th>
            ))}
            {href && <th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={String((r as { id?: unknown }).id ?? i)}>
              {columns.map((c) => (
                <td key={c}>
                  <Cell name={c} value={r[c]} />
                </td>
              ))}
              {href && (
                <td className="row-links">
                  <Link href={href(r)}>Open</Link>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Small objects in a cell: `{ id, name }` shows the name. */
function Cell({ name, value }: { name: string; value: unknown }) {
  if (value && typeof value === 'object' && !Array.isArray(value) && 'name' in value) {
    return <span>{String((value as { name: unknown }).name)}</span>;
  }
  if (value && typeof value === 'object' && 'displayName' in value) {
    return <span>{String((value as { displayName: unknown }).displayName)}</span>;
  }
  return <Scalar name={name} value={value} />;
}

export { Value };

/** A form for one operation of the contract, by its registry key. */
export function Action({
  opKey,
  params,
  label,
  initial,
  prefill,
  collapsed = true,
  onDone,
}: {
  opKey: string;
  params?: Record<string, string>;
  label?: string;
  initial?: Record<string, unknown>;
  prefill?: Record<string, string>;
  collapsed?: boolean;
  onDone?: (result: unknown) => void;
}) {
  return (
    <ActionForm
      op={op(opKey)}
      params={params}
      label={label}
      initial={initial}
      prefill={prefill}
      collapsed={collapsed}
      onDone={onDone}
    />
  );
}
