'use client';

import Link from 'next/link';
import { cellText, formatDate, humanizeCode, isIsoDate, isMoney, isUrl, tone } from './format';
import { createContext, useContext } from 'react';
import { labelOf } from './forms';
import { Icon } from './Icon';
import { Money, StatusBadge, useCodeStyle } from './kit';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Maps a field and its value to a page of the app (`userId` → `/users/<id>`), or null. */
export type LinkResolver = (field: string, value: string) => string | null;

const LinkContext = createContext<LinkResolver>(() => null);

/** Lets each app decide which id fields link to which of its pages. */
export const LinksProvider = LinkContext.Provider;

/** Table cells holding amounts and counts are right-aligned so figures line up. */
export function cellClass(value: unknown): string | undefined {
  return isMoney(value) || typeof value === 'number' ? 'num' : undefined;
}

const CODE = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

/** One value, rendered by what it is: money, date, status, link to another record, URL. */
export function Scalar({ name, value }: { name?: string; value: unknown }) {
  const linkFor = useContext(LinkContext);
  const codes = useCodeStyle();
  if (value === null || value === undefined) return <span className="muted">—</span>;
  if (isMoney(value)) return <Money value={value} />;
  if (isIsoDate(value))
    return (
      <time dateTime={value} className="num">
        {formatDate(value)}
      </time>
    );
  if (isUrl(value)) {
    return (
      <a href={value} target="_blank" rel="noreferrer noopener">
        Open link <Icon name="external" />
      </a>
    );
  }
  const href = name && typeof value === 'string' ? linkFor(name, value) : null;
  if (href && typeof value === 'string') {
    return (
      <Link href={href} className="mono">
        {value.slice(0, 8)}
      </Link>
    );
  }
  if (typeof value === 'string' && tone(value)) return <StatusBadge value={value} />;
  // Codes in a list ("KEBELE_ID", "PASSPORT") are labels, not statuses: chips, the code on hover.
  if (Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'string')) {
    return (
      <span className="chips">
        {value.map((v: string) => (
          <span key={v} className="chip" title={v}>
            {CODE.test(v) ? humanizeCode(v) : v}
          </span>
        ))}
      </span>
    );
  }
  if (typeof value === 'boolean') {
    if (codes === 'codes')
      return <span className={`badge ${value ? 'info' : ''}`}>{value ? 'yes' : 'no'}</span>;
    return <span className={value ? '' : 'muted'}>{value ? 'Yes' : 'No'}</span>;
  }
  if (typeof value === 'number') return <span className="num">{value.toLocaleString('en')}</span>;
  if (codes === 'words' && typeof value === 'string' && CODE.test(value))
    return <span>{humanizeCode(value)}</span>;
  if (typeof value === 'string' && UUID.test(value))
    return (
      <span className="mono id" title={value}>
        {/* Customers never need the full id; staff copy it from record pages. */}
        {codes === 'words' ? value.slice(0, 8) : value}
      </span>
    );
  return <span>{cellText(value)}</span>;
}

/** Any JSON value: objects as definition lists, arrays of objects as tables. */
export function Value({ name, value, depth = 0 }: { name?: string; value: unknown; depth?: number }) {
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="muted">none</span>;
    if (value.every((v) => typeof v === 'object' && v !== null && !Array.isArray(v) && !isMoney(v))) {
      return <ObjectTable rows={value as Record<string, unknown>[]} depth={depth} />;
    }
    return (
      <span>
        {value.map((v, i) => (
          <span key={i}>
            {i > 0 && ', '}
            <Scalar name={name} value={v} />
          </span>
        ))}
      </span>
    );
  }
  if (typeof value === 'object' && value !== null && !isMoney(value)) {
    if (depth > 3) return <code className="json">{JSON.stringify(value)}</code>;
    return <Fields data={value as Record<string, unknown>} depth={depth + 1} />;
  }
  return <Scalar name={name} value={value} />;
}

export function Fields({ data, depth = 0 }: { data: Record<string, unknown>; depth?: number }) {
  const entries = Object.entries(data);
  if (entries.length === 0) return <span className="muted">empty</span>;
  return (
    <dl className={depth > 1 ? 'fields nested' : 'fields'}>
      {entries.map(([k, v]) => (
        <div key={k} className="field">
          <dt>{labelOf(k)}</dt>
          <dd>
            <Value name={k} value={v} depth={depth} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ObjectTable({ rows, depth }: { rows: Record<string, unknown>[]; depth: number }) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].slice(0, 10);
  return (
    <div className="table-wrap">
      <table className="compact">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c} className={cellClass(rows.find((r) => r[c] != null)?.[c])}>
                {labelOf(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((c) => (
                <td key={c} className={cellClass(r[c])}>
                  <Value name={c} value={r[c]} depth={depth + 1} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
