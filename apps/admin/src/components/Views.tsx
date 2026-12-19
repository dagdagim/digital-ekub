'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ApiError, call } from '@digital-ekub/web-kit/client';
import { humanizeCode } from '@digital-ekub/web-kit/format';
import { labelOf } from '@digital-ekub/web-kit/forms';
import { allowed, detailOperations, fillPath, operation, type Operation } from '@/lib/operations';
import type { Section } from '@/lib/sections';
import {
  ActionForm,
  cellClass,
  EmptyState,
  Fields,
  Icon,
  Loading,
  Notice,
  Scalar,
  Value,
} from '@digital-ekub/web-kit/ui';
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

function nextCursorOf(res: unknown): string | null {
  const page = (res as { page?: { nextCursor?: string | null } } | null)?.page;
  return page?.nextCursor ?? null;
}

export function ErrorBox({ error }: { error: unknown }) {
  if (error instanceof ApiError) {
    return (
      <Notice tone="bad" role="alert" title={error.problem.code ?? 'Error'}>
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

function Denied({ op }: { op: Operation }) {
  return (
    <Notice tone="warn" title="Not available to your roles">
      You do not have permission for this (<span className="mono">{op.permissions.join(', ')}</span>).
    </Notice>
  );
}

function PageActions({ keys }: { keys?: string[] }) {
  const { permissions } = useMe();
  const ops = (keys ?? []).map(operation).filter((op) => allowed(op, permissions));
  if (ops.length === 0) return null;
  return (
    <div className="page-actions">
      {ops.map((op) => (
        <ActionForm key={`${op.method} ${op.path}`} op={op} />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------------------------- filters

function Filters({
  op,
  value,
  onChange,
}: {
  op: Operation;
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}) {
  const [draft, setDraft] = useState(value);
  if (op.query.length === 0) return null;
  return (
    <form
      className="filters"
      onSubmit={(e) => {
        e.preventDefault();
        onChange(draft);
      }}
    >
      {op.query.map((q) => {
        const v = draft[q.name] ?? '';
        const set = (x: string) => setDraft((d) => ({ ...d, [q.name]: x }));
        const s = q.schema;
        return (
          <label key={q.name}>
            <span>{labelOf(q.name)}</span>
            {s.enum ? (
              <select value={v} onChange={(e) => set(e.target.value)}>
                <option value="">Any</option>
                {s.enum.map((o) => (
                  <option key={String(o)} value={String(o)}>
                    {humanizeCode(String(o))}
                  </option>
                ))}
              </select>
            ) : s.type === 'boolean' ? (
              <select value={v} onChange={(e) => set(e.target.value)}>
                <option value="">Any</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            ) : (
              <input
                value={v}
                type={s.format === 'date-time' ? 'datetime-local' : 'text'}
                placeholder={q.description ?? ''}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </label>
        );
      })}
      <div className="row">
        <button type="submit" className="primary">
          Apply
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft({});
            onChange({});
          }}
        >
          Clear
        </button>
      </div>
    </form>
  );
}

function toApiQuery(op: Operation, filters: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const q of op.query) {
    const v = filters[q.name];
    if (!v) continue;
    out[q.name] = q.schema.format === 'date-time' ? new Date(v).toISOString() : v;
  }
  return out;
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
  const rows = (q.data?.pages ?? []).flatMap(rowsOf);
  const single = q.data?.pages.length === 1 && rowsOf(q.data.pages[0]).length === 0 ? q.data.pages[0] : null;
  const cols = columnsFor(section, rows);
  const rowKey = section.rowKey ?? 'id';
  const rowActions = (section.rowActions ?? []).map(operation).filter((o) => allowed(o, permissions));

  return (
    <>
      <PageActions keys={section.pageActions} />
      <Filters
        key={search.toString()}
        op={op}
        value={filters}
        onChange={(f) => {
          const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
          router.push(qs ? `?${qs}` : '?');
        }}
      />
      {q.isPending && <Loading lines={6} />}
      {q.isError && <ErrorBox error={q.error} />}
      {q.isSuccess &&
        rows.length === 0 &&
        (single &&
        typeof single === 'object' &&
        !Array.isArray(single) &&
        Object.keys(single).some((k) => k !== 'data' && k !== 'page') ? (
          <Value value={single} />
        ) : (
          <div className="panel">
            <EmptyState
              icon="inbox"
              title={Object.keys(filters).length > 0 ? 'Nothing matches these filters' : 'Nothing here'}
              body={
                Object.keys(filters).length > 0
                  ? 'Clear the filters to see everything.'
                  : 'This queue is empty.'
              }
            />
          </div>
        ))}
      {rows.length > 0 && (
        <div className="table-meta muted">
          {rows.length}
          {q.hasNextPage ? '+' : ''} row{rows.length === 1 ? '' : 's'}
        </div>
      )}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c} className={cellClass(rows.find((r) => r[c] != null)?.[c])}>
                    {labelOf(c)}
                  </th>
                ))}
                {(section.detail || rowActions.length > 0) && (
                  <th>
                    <span className="sr-only">Open</span>
                  </th>
                )}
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
                  actions={rowActions}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q.hasNextPage && (
        <div className="load-more">
          <button onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>
            {q.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </>
  );
}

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
  const id = String(row[rowKey] ?? '');
  return (
    <>
      <tr>
        {cols.map((c) => (
          <td key={c} className={cellClass(row[c])}>
            <Scalar name={c} value={row[c]} />
          </td>
        ))}
        {(section.detail || actions.length > 0) && (
          <td className="row-links">
            {section.detail && id && (
              <Link href={`/${section.key}/${encodeURIComponent(id)}`}>
                Open <Icon name="chevronRight" />
              </Link>
            )}
            {!section.detail && (
              <button className="link" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                {open ? 'Hide' : 'Details'} <Icon name={open ? 'chevronDown' : 'chevronRight'} />
              </button>
            )}
          </td>
        )}
      </tr>
      {open && (
        <tr className="expanded">
          <td colSpan={cols.length + 1}>
            <Fields data={row} />
            <div className="page-actions">
              {actions.map((op) => (
                <ActionForm
                  key={op.path}
                  op={op}
                  params={{ [op.pathParams[0] ?? 'id']: id }}
                  initial={row}
                  prefill={section.prefill}
                />
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export function columnsFor(section: Section, rows: Row[]): string[] {
  const present = new Set(rows.flatMap((r) => Object.keys(r)));
  const preferred = (section.columns ?? []).filter((c) => present.has(c));
  if (preferred.length >= 3) return preferred;
  const simple = [...present].filter((k) =>
    rows.some((r) => r[k] !== null && (typeof r[k] !== 'object' || 'amount' in (r[k] as object))),
  );
  return [...new Set([...preferred, ...simple.filter((k) => k !== 'id')])].slice(0, 8);
}

// --------------------------------------------------------------------------------------- detail

export function DetailView({ section, id }: { section: Section; id: string }) {
  const { permissions } = useMe();
  const op = operation(section.detail!);
  const param = op.pathParams[0] ?? 'id';
  const canRead = allowed(op, permissions);
  const [unmask, setUnmask] = useState(false);
  const hasUnmask = op.query.some((x) => x.name === 'unmask');

  const q = useQuery({
    queryKey: ['detail', op.path, id, unmask],
    enabled: canRead,
    queryFn: () =>
      call<Row>('GET', fillPath(op.path, { [param]: id }), { query: unmask ? { unmask: true } : {} }),
    refetchInterval: (query) => {
      const p = section.pollWhile;
      const v = p && (query.state.data as Row | undefined)?.[p.field];
      return p && typeof v === 'string' && p.values.includes(v) ? 3000 : false;
    },
  });

  const { actions, views: allViews } = detailOperations(op.path);
  const extra = (section.extraActions ?? []).map((x) => ({ ...x, operation: operation(x.op) }));
  const order = section.actionOrder ?? [];
  const rank = (a: Operation) => {
    const i = order.indexOf(a.path.split('/').pop() ?? '');
    return i < 0 ? order.length : i;
  };
  const visible = actions.filter((a) => allowed(a, permissions)).sort((a, b) => rank(a) - rank(b));
  const itemView = section.itemViews ? operation(section.itemViews.op) : null;
  const canViewItems = itemView !== null && allowed(itemView, permissions);
  // The per-item buttons replace the generic lookup for the same operation.
  const views = canViewItems ? allViews.filter((v) => v.path !== itemView.path) : allViews;
  const items = section.itemViews && q.data ? q.data[section.itemViews.field] : undefined;

  if (!canRead) return <Denied op={op} />;
  return (
    <div className="detail">
      <div className="detail-main">
        {hasUnmask && permissions.has('users:read_pii') && (
          <label className="check">
            <input type="checkbox" checked={unmask} onChange={(e) => setUnmask(e.target.checked)} />
            <span>Show full contact details (recorded in the audit log)</span>
          </label>
        )}
        {q.isPending && <Loading lines={8} />}
        {q.isError && <ErrorBox error={q.error} />}
        {q.data && <Fields data={q.data} />}
      </div>
      <aside className="detail-actions" aria-label="Actions">
        {canViewItems && section.itemViews && Array.isArray(items) && items.length > 0 && (
          <ItemViews
            op={itemView}
            spec={section.itemViews}
            items={items as Row[]}
            params={{ [param]: id, id }}
          />
        )}
        <h2>Actions</h2>
        {visible.length === 0 && extra.length === 0 && (
          <p className="muted">No actions are available to your roles.</p>
        )}
        {visible.map((a) => (
          <ActionForm key={`${a.method} ${a.path}`} op={a} params={{ [param]: id, id }} />
        ))}
        {extra
          .filter((x) => allowed(x.operation, permissions))
          .map((x) => (
            <ActionForm key={x.op} op={x.operation} params={x.sameId ? { id } : {}} />
          ))}
        {views.filter((v) => allowed(v, permissions)).length > 0 && <h2>Lookups</h2>}
        {views
          .filter((v) => allowed(v, permissions))
          .map((v) => (
            <LookupForm key={v.path} op={v} params={{ [param]: id, id }} />
          ))}
      </aside>
    </div>
  );
}

/**
 * One "View" per item (a KYC document): fetches its short-lived URL and opens it in a new tab.
 * The tab is opened before the request so pop-up blockers allow it; without one, a link is shown.
 */
function ItemViews({
  op,
  spec,
  items,
  params,
}: {
  op: Operation;
  spec: NonNullable<Section['itemViews']>;
  items: Row[];
  params: Record<string, string>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(null);
  async function view(itemId: string) {
    setError(null);
    setBusy(itemId);
    const tab = window.open('', '_blank');
    try {
      const res = await call<{ url?: string }>('GET', fillPath(op.path, { ...params, [spec.param]: itemId }));
      if (!res.url) throw new Error('No link came back for this document.');
      if (tab) {
        tab.opener = null;
        tab.location.href = res.url;
      } else {
        setLinks((l) => ({ ...l, [itemId]: res.url! }));
      }
    } catch (err) {
      tab?.close();
      setError(err);
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <h2>{labelOf(spec.field)}</h2>
      <ul className="item-views">
        {items.map((item, i) => {
          const itemId = String(item.id ?? '');
          return (
            <li key={itemId || i}>
              <span title={String(item[spec.label] ?? '')}>
                {typeof item[spec.label] === 'string'
                  ? humanizeCode(item[spec.label] as string)
                  : String(item[spec.label] ?? '—')}
              </span>
              {links[itemId] ? (
                <a href={links[itemId]} target="_blank" rel="noreferrer noopener">
                  Open <Icon name="external" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void view(itemId)}
                  disabled={!itemId || busy === itemId}
                  aria-label={`View ${typeof item[spec.label] === 'string' ? humanizeCode(item[spec.label] as string) : 'item'} ${i + 1}`}
                >
                  <Icon name="eye" /> {busy === itemId ? 'Opening…' : 'View'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error !== null && <ErrorBox error={error} />}
      <p className="muted item-views-note">Links expire after a few minutes; each view is audited.</p>
    </>
  );
}

/** A GET with extra path parameters (document or evidence view URL, raw webhook payload). */
function LookupForm({ op, params }: { op: Operation; params: Record<string, string> }) {
  const missing = op.pathParams.filter((p) => !params[p]);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [result, setResult] = useState<unknown>(undefined);
  const [error, setError] = useState<unknown>(null);
  const label = labelOf(
    op.path
      .split('/')
      .filter((s) => !s.startsWith('{'))
      .slice(-2)
      .join(' '),
  );
  return (
    <form
      className="action-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          setResult(await call('GET', fillPath(op.path, { ...params, ...vals })));
        } catch (err) {
          setError(err);
        }
      }}
    >
      <h3>{label}</h3>
      {missing.map((p) => (
        <label key={p}>
          <span>{labelOf(p)}</span>
          <input
            required
            value={vals[p] ?? ''}
            onChange={(e) => setVals((s) => ({ ...s, [p]: e.target.value.trim() }))}
          />
        </label>
      ))}
      {error !== null && <ErrorBox error={error} />}
      {result !== undefined && <Value value={result} />}
      <div className="form-actions">
        <button type="submit">Open</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------------- query/lookup

export function QueryView({ section }: { section: Section }) {
  const { permissions } = useMe();
  const op = operation(section.read!);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = toApiQuery(op, filters);
  const q = useQuery({
    queryKey: ['query', op.path, query],
    enabled: allowed(op, permissions),
    queryFn: () => call('GET', op.path, { query }),
  });
  if (!allowed(op, permissions)) return <Denied op={op} />;
  return (
    <>
      <PageActions keys={section.pageActions} />
      <Filters op={op} value={filters} onChange={setFilters} />
      <div className="toolbar">
        <button onClick={() => q.refetch()} disabled={q.isFetching}>
          <Icon name="refresh" /> {q.isFetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {q.isPending && <Loading lines={6} />}
      {q.isError && <ErrorBox error={q.error} />}
      {q.data !== undefined && (
        <div className="panel">
          <div className="panel-body">
            <Value value={q.data} />
          </div>
        </div>
      )}
    </>
  );
}

export function LookupView({ section }: { section: Section }) {
  const router = useRouter();
  const [id, setId] = useState('');
  return (
    <>
      <PageActions keys={section.pageActions} />
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          if (id.trim()) router.push(`/${section.key}/${encodeURIComponent(id.trim())}`);
        }}
      >
        <label>
          <span>Id</span>
          <input
            className="mono"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="Paste an id"
          />
        </label>
        <div className="row">
          <button type="submit" className="primary">
            Open
          </button>
        </div>
      </form>
    </>
  );
}
