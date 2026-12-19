'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { call } from '@digital-ekub/web-kit/client';
import { humanizeCode } from '@digital-ekub/web-kit/format';
import { labelOf } from '@digital-ekub/web-kit/forms';
import { cellClass, EmptyState, Icon, PageHeader, Scalar } from '@digital-ekub/web-kit/ui';
import { allowed, operation } from '@/lib/operations';
import { section } from '@/lib/sections';
import { useMe } from './Providers';
import { columnsFor, rowsOf } from './Views';

const A = '/api/v1/admin';

/** Work waiting for staff. Each tile counts the first page (up to 50) and links to the queue. */
const TILES = [
  {
    title: 'Open alerts',
    op: `GET ${A}/operations/alerts`,
    query: { status: 'OPEN' },
    section: 'alerts',
    href: '/alerts?status=OPEN',
  },
  {
    title: 'KYC to review',
    op: `GET ${A}/kyc/queue`,
    query: { status: 'SUBMITTED' },
    section: 'kyc',
    href: '/kyc?status=SUBMITTED',
  },
  {
    title: 'Overdue disputes',
    op: `GET ${A}/disputes`,
    query: { overdue: 'true' },
    section: 'disputes',
    href: '/disputes?overdue=true',
  },
  {
    title: 'Escalated disputes',
    op: `GET ${A}/disputes`,
    query: { status: 'ESCALATED' },
    section: 'disputes',
    href: '/disputes?status=ESCALATED',
  },
  {
    title: 'Pending approvals',
    op: `GET ${A}/approval-requests`,
    query: { status: 'PENDING' },
    section: 'approvals',
    href: '/approvals?status=PENDING',
  },
  {
    title: 'Payouts to approve',
    op: `GET ${A}/payouts`,
    query: { status: 'PENDING_APPROVAL' },
    section: 'payouts',
    href: '/payouts?status=PENDING_APPROVAL',
  },
  {
    title: 'Failed payouts',
    op: `GET ${A}/payouts`,
    query: { status: 'FAILED' },
    section: 'payouts',
    href: '/payouts?status=FAILED',
  },
  {
    title: 'Refunds requested',
    op: `GET ${A}/refunds`,
    query: { status: 'REQUESTED' },
    section: 'refunds',
    href: '/refunds?status=REQUESTED',
  },
  {
    title: 'Blocking risk events',
    op: `GET ${A}/risk-events`,
    query: { status: 'OPEN', blocking: 'true' },
    section: 'risk',
    href: '/risk?status=OPEN&blocking=true',
  },
  {
    title: 'Financial dead letters',
    op: `GET ${A}/operations/dead-letters`,
    query: { status: 'OPEN', financial: 'true' },
    section: 'dead-letters',
    href: '/dead-letters?status=OPEN&financial=true',
  },
] as const;

type Queue = (typeof TILES)[number];

/** The first page of a queue. The tile and the list under it share one request. */
function useQueue({ op, query }: Queue) {
  const path = operation(op).path;
  return useQuery({
    queryKey: ['tile', path, query],
    queryFn: () => call('GET', path, { query: { ...query, limit: 50 } }),
    refetchInterval: 60_000,
  });
}

/** What waits in one queue, in the API's order; nothing when it is clear. */
function NextUp({ queue }: { queue: Queue }) {
  const rows = rowsOf(useQueue(queue).data);
  const s = section(queue.section);
  if (!s || rows.length === 0) return null;
  // The queue's own filter is the same on every row, so its column says nothing here.
  const cols = columnsFor(s, rows)
    .filter((c) => !(c in queue.query))
    .slice(0, 5);
  const key = s.rowKey ?? 'id';
  return (
    <section className="next-up">
      <header>
        <h2>{queue.title}</h2>
        <Link href={queue.href}>
          See all <Icon name="arrowRight" />
        </Link>
      </header>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c} className={cellClass(rows.find((r) => r[c] != null)?.[c])}>
                  {labelOf(c)}
                </th>
              ))}
              {s.detail && (
                <th>
                  <span className="sr-only">Open</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 5).map((r, i) => (
              <tr key={String(r[key] ?? i)}>
                {cols.map((c) => (
                  <td key={c} className={cellClass(r[c])}>
                    <Scalar name={c} value={r[c]} />
                  </td>
                ))}
                {s.detail && (
                  <td className="row-links">
                    <Link href={`/${s.key}/${encodeURIComponent(String(r[key]))}`}>
                      Open <Icon name="chevronRight" />
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Tile(queue: Queue) {
  const { title, href } = queue;
  const q = useQueue(queue);
  const n = q.data === undefined ? null : rowsOf(q.data).length;
  const more = (q.data as { page?: { nextCursor?: string | null } } | undefined)?.page?.nextCursor;
  const state = q.isError ? 'error' : n === null ? 'loading' : n > 0 ? 'attention' : 'clear';
  return (
    <Link href={href} className={`tile ${state}`}>
      <span className="tile-title">{title}</span>
      <span className="tile-value" aria-live="polite">
        {q.isError ? '—' : n === null ? '·' : `${n}${more ? '+' : ''}`}
      </span>
      <span className="tile-state">
        {state === 'error' ? (
          <>
            <Icon name="alert" /> Could not load
          </>
        ) : state === 'attention' ? (
          <>
            Open queue <Icon name="arrowRight" />
          </>
        ) : state === 'clear' ? (
          <>
            <Icon name="check" /> Clear
          </>
        ) : (
          'Loading…'
        )}
      </span>
    </Link>
  );
}

export function Dashboard() {
  const { me, permissions } = useMe();
  const tiles = TILES.filter((t) => allowed(operation(t.op), permissions));
  const chain = operation(`GET ${A}/audit/chain-status`);
  const showChain = allowed(chain, permissions);
  // The same check the Audit chain page runs: { valid, brokenAtId }.
  const audit = useQuery({
    queryKey: ['chain'],
    enabled: showChain,
    queryFn: () => call<{ valid?: boolean; brokenAtId?: string | null }>('GET', chain.path),
  });
  const broken = audit.data?.valid === false;
  return (
    <>
      <PageHeader
        title="Work queues"
        sub={
          <>
            {me?.email} · {me?.roles.map(humanizeCode).join(', ') || 'No roles'}. Counts refresh every minute.
          </>
        }
      />
      {tiles.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="No work queues for your roles"
          body="Use the menu for the sections you can see."
        />
      ) : (
        <div className="tiles">
          {tiles.map((t) => (
            <Tile key={t.title} {...t} />
          ))}
        </div>
      )}
      {tiles.map((t) => (
        <NextUp key={t.title} queue={t} />
      ))}
      {showChain && (
        <div
          className={`chain-status ${broken ? 'broken' : audit.data ? 'intact' : 'checking'}`}
          role={broken ? 'alert' : 'status'}
        >
          <Icon name={broken ? 'alert' : audit.data ? 'checkCircle' : 'clock'} />
          {audit.isError ? (
            <span>
              <strong>Audit chain</strong> could not be checked just now.
            </span>
          ) : broken ? (
            <span>
              <strong>Audit chain broken</strong> at entry{' '}
              <span className="mono">{audit.data?.brokenAtId ?? 'unknown'}</span>. Treat this as an incident.
            </span>
          ) : audit.data ? (
            <span>
              <strong>Audit chain intact.</strong> Every entry checks against the one before it.
            </span>
          ) : (
            <span>Checking the audit chain…</span>
          )}
          <Link href="/audit-chain">Details</Link>
        </div>
      )}
    </>
  );
}
