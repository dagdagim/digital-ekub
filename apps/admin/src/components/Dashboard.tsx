'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { call } from '@digital-ekub/web-kit/client';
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
  return (
    <Link href={href} className={`tile ${n ? 'attention' : ''}`}>
      <span className="tile-value">{q.isError ? '!' : n === null ? '…' : `${n}${more ? '+' : ''}`}</span>
      <span className="tile-title">{title}</span>
    </Link>
  );
}

export function Dashboard() {
  const { me, permissions } = useMe();
  const tiles = TILES.filter((t) => allowed(operation(t.op), permissions));
  const chain = operation(`GET ${A}/audit/chain-status`);
  const showChain = allowed(chain, permissions);
  const audit = useQuery({
    queryKey: ['chain'],
    enabled: showChain,
    queryFn: () => call<Record<string, unknown>>('GET', chain.path),
  });
  return (
    <>
      <header className="page-head">
        <h1>Dashboard</h1>
        <p className="muted">
          Signed in as {me?.email} · {me?.roles.join(', ') || 'no roles'}
        </p>
      </header>
      {tiles.length === 0 ? (
        <p className="muted">Your roles give you no work queues. Use the menu for what you can see.</p>
      ) : (
        <div className="tiles">
          {tiles.map((t) => (
            <Tile key={t.title} {...t} />
          ))}
        </div>
      )}
      {showChain && audit.data && (
        <p className="muted">
          Audit chain:{' '}
          <Link href="/audit-chain">{String(audit.data.status ?? audit.data.ok ?? 'see details')}</Link>
        </p>
      )}
    </>
  );
}
