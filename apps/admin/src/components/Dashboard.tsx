'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { call } from '@digital-ekub/web-kit/client';
import { EmptyState, Icon, PageHeader } from '@digital-ekub/web-kit/ui';
import { allowed, operation } from '@/lib/operations';
import { useMe } from './Providers';
import { rowsOf } from './Views';

const A = '/api/v1/admin';

/** Work waiting for staff. Each tile counts the first page (up to 50) and links to the queue. */
const TILES = [
  {
    title: 'Open alerts',
    op: `GET ${A}/operations/alerts`,
    query: { status: 'OPEN' },
    href: '/alerts?status=OPEN',
  },
  {
    title: 'KYC to review',
    op: `GET ${A}/kyc/queue`,
    query: { status: 'SUBMITTED' },
    href: '/kyc?status=SUBMITTED',
  },
  {
    title: 'Overdue disputes',
    op: `GET ${A}/disputes`,
    query: { overdue: 'true' },
    href: '/disputes?overdue=true',
  },
  {
    title: 'Escalated disputes',
    op: `GET ${A}/disputes`,
    query: { status: 'ESCALATED' },
    href: '/disputes?status=ESCALATED',
  },
  {
    title: 'Pending approvals',
    op: `GET ${A}/approval-requests`,
    query: { status: 'PENDING' },
    href: '/approvals?status=PENDING',
  },
  {
    title: 'Payouts to approve',
    op: `GET ${A}/payouts`,
    query: { status: 'PENDING_APPROVAL' },
    href: '/payouts?status=PENDING_APPROVAL',
  },
  {
    title: 'Failed payouts',
    op: `GET ${A}/payouts`,
    query: { status: 'FAILED' },
    href: '/payouts?status=FAILED',
  },
  {
    title: 'Refunds requested',
    op: `GET ${A}/refunds`,
    query: { status: 'REQUESTED' },
    href: '/refunds?status=REQUESTED',
  },
  {
    title: 'Blocking risk events',
    op: `GET ${A}/risk-events`,
    query: { status: 'OPEN', blocking: 'true' },
    href: '/risk?status=OPEN&blocking=true',
  },
  {
    title: 'Financial dead letters',
    op: `GET ${A}/operations/dead-letters`,
    query: { status: 'OPEN', financial: 'true' },
    href: '/dead-letters?status=OPEN&financial=true',
  },
] as const;

function Tile({ title, op, query, href }: (typeof TILES)[number]) {
  const path = operation(op).path;
  const q = useQuery({
    queryKey: ['tile', path, query],
    queryFn: () => call('GET', path, { query: { ...query, limit: 50 } }),
    refetchInterval: 60_000,
  });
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
            Signed in as {me?.email} · {me?.roles.join(', ') || 'no roles'}. Counts refresh every minute.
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
