'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import {
  Avatar,
  cellClass,
  EmptyState,
  Fields,
  formatDate,
  Icon,
  isIsoDate,
  Loading,
  Scalar,
  useWords,
  Value,
} from '@digital-ekub/web-kit/ui';
import { allowed, operation, type Operation } from '@/lib/operations';
import type { Section } from '@/lib/sections';
import { since } from '@/lib/words';
import {
  Denied,
  ErrorBox,
  nextCursorOf,
  rowsOf,
  StaffAction,
  withNested,
  worksNow,
  type Row,
} from './common';
import { useMe } from './Providers';

type Filters = Record<string, string>;

export function PageActions({ keys }: { keys?: string[] }) {
  const { permissions } = useMe();
  const ops = (keys ?? []).map(operation).filter((op) => allowed(op, permissions));
  if (ops.length === 0) return null;
  return (
    <div className="page-actions">
      {ops.map((op) => (
        <StaffAction key={`${op.method} ${op.path}`} op={op} />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------------------------- filters

export function toApiQuery(op: Operation, filters: Filters): Filters {
  const out: Filters = {};
  for (const q of op.query) {
    const v = filters[q.name];
    if (!v) continue;
    out[q.name] = q.schema.format === 'date-time' ? new Date(v).toISOString() : v;
  }
  return out;
}

const same = (a: Filters, b: Filters) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);

/** The usual filters as buttons, one search box, and every other filter behind "More filters". */
export function FilterBar({
  section,
  op,
  value,
  onChange,
}: {
  section: Section;
  op: Operation;
  value: Filters;
  onChange: (v: Filters) => void;
}) {
  const { code, label } = useWords();
  const { quick = [], search } = section;
  const rest = op.query.filter((q) => q.name !== search?.param);
  const searched = search ? value[search.param] : undefined;
  const { [search?.param ?? '']: _, ...unsearched } = value;
  const isQuick = Object.keys(unsearched).length === 0 || quick.some((q) => same(q.query, unsearched));
  const [open, setOpen] = useState(!isQuick);
  const [text, setText] = useState(searched ?? '');
  if (op.query.length === 0) return null;
  const set = (name: string, v: string) => {
    const next = { ...value, [name]: v };
    if (!v) delete next[name];
    onChange(next);
  };
  return (
    <div className="filter-bar">
      {(quick.length > 0 || search) && (
        <div className="filter-main">
          {quick.length > 0 && (
            <div className="pills" role="group" aria-label="Show">
              {[{ label: 'All', query: {} as Filters }, ...quick].map((q) => (
                <button
                  key={q.label}
                  type="button"
                  aria-pressed={same(q.query, value)}
                  onClick={() => onChange(q.query)}
                >
                  {q.label}
                </button>
              ))}
            </div>
          )}
          {search && (
            <form
              className="find small"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                onChange(text.trim() ? { [search.param]: text.trim() } : {});
              }}
            >
              <Icon name="search" />
              <input
                type="search"
                aria-label={search.placeholder}
                placeholder={search.placeholder}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (e.target.value === '' && searched) onChange({});
                }}
              />
            </form>
          )}
          {rest.length > 0 && (
            <button
              type="button"
              className="ghost filter-more"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <Icon name="sliders" /> More filters
            </button>
          )}
        </div>
      )}
      {(open || (quick.length === 0 && !search)) && (
        <div className="filters">
          {rest.map((q) => {
            const s = q.schema;
            const v = value[q.name] ?? '';
            const options: Array<[string, string]> | null = s.enum
              ? s.enum.map((o) => [String(o), section.codes?.[String(o)] ?? code(String(o))])
              : s.type === 'boolean'
                ? [
                    ['true', 'Yes'],
                    ['false', 'No'],
                  ]
                : null;
            return (
              <label key={q.name}>
                <span>{section.labels?.[q.name] ?? label(q.name)}</span>
                {options ? (
                  <select value={v} onChange={(e) => set(q.name, e.target.value)}>
                    <option value="">Any</option>
                    {options.map(([o, words]) => (
                      <option key={o} value={o}>
                        {words}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    key={v}
                    defaultValue={v}
                    type={s.format === 'date-time' ? 'datetime-local' : 'text'}
                    onBlur={(e) => e.target.value !== v && set(q.name, e.target.value.trim())}
                    onKeyDown={(e) => e.key === 'Enter' && set(q.name, e.currentTarget.value.trim())}
                  />
                )}
              </label>
            );
          })}
          {Object.keys(value).length > 0 && (
            <button type="button" className="ghost" onClick={() => onChange({})}>
              <Icon name="x" /> Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------------------- list

export function ListView({ section }: { section: Section }) {
  const { permissions } = useMe();
  const op = operation(section.read!);
  const router = useRouter();
  const search = useSearchParams();
  const filters = useMemo(() => Object.fromEntries(search.entries()), [search]);
  const query = toApiQuery(op, filters);
  const canRead = allowed(op, permissions);

  const q = useInfiniteQuery({
    queryKey: ['list', op.path, query],
    enabled: canRead,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      call('GET', op.path, {
        query: { ...query, ...(op.paginated ? { limit: 50 } : {}), cursor: pageParam ?? undefined },
      }),
    getNextPageParam: (last) => (op.paginated ? nextCursorOf(last) : null),
  });

  if (!canRead) return <Denied op={op} />;
  const rows = (q.data?.pages ?? []).flatMap(rowsOf).map((r) => withNested(section, r));
  const filtered = Object.keys(filters).length > 0;
  return (
    <>
      <PageActions keys={section.pageActions} />
      <FilterBar
        key={section.key}
        section={section}
        op={op}
        value={filters}
        onChange={(f) => {
          const qs = new URLSearchParams(f).toString();
          router.push(qs ? `?${qs}` : '?');
        }}
      />
      {q.isPending && (
        <div className="panel todo-loading">
          <Loading lines={6} />
        </div>
      )}
      {q.isError && <ErrorBox error={q.error} />}
      {q.isSuccess && rows.length === 0 && (
        <div className="panel">
          <EmptyState
            icon={filtered ? 'search' : section.icon}
            title={filtered ? 'Nothing found' : 'Nothing here yet'}
            body={
              filtered
                ? 'Try another filter, or look at all.'
                : 'It will show here as soon as there is something.'
            }
            action={
              filtered && (
                <button className="small" onClick={() => router.push('?')}>
                  Show all
                </button>
              )
            }
          />
        </div>
      )}
      {rows.length > 0 && <Table section={section} rows={rows} />}
      {rows.length > 0 && (
        <div className="list-foot">
          <span className="muted">
            {rows.length}
            {q.hasNextPage ? ' shown, there are more' : ' in all'}
          </span>
          {q.hasNextPage && (
            <button onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>
              {q.isFetchingNextPage ? 'Loading…' : 'Show more'}
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Table({ section, rows }: { section: Section; rows: Row[] }) {
  const { permissions } = useMe();
  const { label } = useWords();
  const cols = columnsFor(section, rows);
  const rowKey = section.rowKey ?? 'id';
  const actions = (section.rowActions ?? []).map(operation).filter((o) => allowed(o, permissions));
  return (
    <div className="table-wrap">
      <table className="records">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c} className={cellClass(rows.find((r) => r[c] != null)?.[c])}>
                {section.labels?.[c] ?? label(c)}
              </th>
            ))}
            <th>
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <ListRow
              key={String(r[rowKey] ?? i)}
              row={r}
              cols={cols}
              section={section}
              rowKey={rowKey}
              actions={actions}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The whole row opens the record; without a page of its own it opens in place. */
function ListRow({
  row,
  cols,
  section,
  rowKey,
  actions,
}: {
  row: Row;
  cols: string[];
  section: Section;
  rowKey: string;
  actions: Operation[];
}) {
  const [open, setOpen] = useState(false);
  const { label } = useWords();
  const id = String(row[rowKey] ?? '');
  const offered = actions.filter((op) => worksNow(section, op, row));
  return (
    <>
      <tr className={open ? 'open' : ''}>
        {cols.map((c, i) => (
          <td key={c} className={cellClass(row[c])} data-label={section.labels?.[c] ?? label(c)}>
            {i === 0 ? (
              <Lead section={section} column={c} row={row} />
            ) : (
              <Cell section={section} column={c} value={row[c]} />
            )}
          </td>
        ))}
        <td className="row-links">
          {section.detail && id ? (
            <Link className="row-open" href={`/${section.key}/${encodeURIComponent(id)}`}>
              <span className="sr-only">Open</span>
              <Icon name="chevronRight" />
            </Link>
          ) : (
            <button className="link row-open" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              <span className="sr-only">{open ? 'Close' : 'Open'}</span>
              <Icon name={open ? 'chevronDown' : 'chevronRight'} />
            </button>
          )}
        </td>
      </tr>
      {open && (
        <tr className="expanded">
          <td colSpan={cols.length + 1}>
            <Fields data={row} />
            {offered.length > 0 && (
              <div className="page-actions">
                {offered.map((op) => (
                  <StaffAction
                    key={op.path}
                    op={op}
                    params={{ [op.pathParams[0] ?? 'id']: id }}
                    initial={row}
                    prefill={section.prefill}
                  />
                ))}
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

/** The first column names the record: people get their picture. */
function Lead({ section, column, row }: { section: Section; column: string; row: Row }) {
  const v = row[column];
  const person = section.key === 'users' || section.key === 'payouts';
  const name = typeof v === 'string' ? v : null;
  return (
    <span className="lead">
      {person && <Avatar name={name ?? '?'} />}
      <strong>
        {person ? (name ?? 'No name yet') : <Cell section={section} column={column} value={v} />}
      </strong>
    </span>
  );
}

export function Cell({ section, column, value }: { section: Section; column: string; value: unknown }) {
  if (section.ages?.includes(column) && isIsoDate(value))
    return (
      <time dateTime={value} title={formatDate(value)}>
        {since(value)}
      </time>
    );
  if (column === 'openRiskEvents')
    return Number(value) > 0 ? (
      <span className="badge bad">{String(value)}</span>
    ) : (
      <span className="muted">None</span>
    );
  if (value && typeof value === 'object' && !Array.isArray(value) && 'name' in value)
    return <>{String((value as { name: unknown }).name)}</>;
  if (value && typeof value === 'object' && !Array.isArray(value) && !('amount' in value))
    return <Value value={value} depth={2} />;
  return <Scalar name={column} value={value} />;
}

export function columnsFor(section: Section, rows: Row[]): string[] {
  const present = new Set(rows.flatMap((r) => Object.keys(r)));
  const preferred = (section.columns ?? []).filter((c) => present.has(c));
  if (preferred.length >= 3) return preferred;
  const simple = [...present].filter((k) =>
    rows.some((r) => r[k] !== null && (typeof r[k] !== 'object' || 'amount' in (r[k] as object))),
  );
  return [...new Set([...preferred, ...simple.filter((k) => k !== 'id')])].slice(0, 6);
}
