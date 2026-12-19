'use client';

import Link from 'next/link';
import { Async, EmptyState, Icon, Money, PageHead, StatusBadge } from '@/components/ui';
import { formatDue } from '@/components/ekub';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';

type Amount = { amount: string; currency: string };
/** The dashboard is not described in the contract; this is what organizer.service.ts returns. */
interface Dashboard {
  plan: { tier: string; maxActiveGroups: number };
  groups: Array<{
    id: string;
    name: string;
    status: string;
    currentRound: {
      roundNumber: number;
      contributionDeadline: string;
      overdueByDeadline: boolean;
      expected: Amount;
      collected: Amount;
      settledObligations: number;
      totalObligations: number;
    } | null;
    outstanding: { count: number; amount: Amount; overdueCount: number };
    pendingApplications: number;
    openDisputes: number;
    pendingPayouts: number;
  }>;
}

/** Every Ekub the customer runs: what has come in this round, and what needs them. */
export default function Organizer() {
  const me = useMe();
  const q = useApi('/api/v1/organizer/dashboard');
  if (!me.capabilities.canOrganize)
    return (
      <EmptyState
        icon="briefcase"
        title="Verify your ID to organise"
        body="An organizer is responsible for other people’s money, so we check who they are first."
        action={
          <Link href="/profile" className="button primary">
            Verify my ID
          </Link>
        }
      />
    );
  return (
    <>
      <PageHead
        title="Organise"
        actions={
          <Link href="/ekubs/new" className="button primary">
            <Icon name="plus" /> Create an Ekub
          </Link>
        }
      />
      <Async
        q={q}
        lines={6}
        empty={(d) => (d as Dashboard | null)?.groups.length === 0}
        emptyState={{
          icon: 'briefcase',
          title: 'You do not organise an Ekub yet',
          body: 'Create one, invite the people you trust, and start when it is full.',
        }}
      >
        {(d) => (
          <div className="runs">
            {(d as unknown as Dashboard).groups.map((g) => {
              const r = g.currentRound;
              const needs = [
                g.outstanding.overdueCount > 0 && count(g.outstanding.overdueCount, 'late payment'),
                g.pendingApplications > 0 && count(g.pendingApplications, 'join request'),
                g.pendingPayouts > 0 && count(g.pendingPayouts, 'payout', 'to finish'),
                g.openDisputes > 0 && count(g.openDisputes, 'open dispute'),
              ].filter(Boolean);
              return (
                <section key={g.id} className="panel run" aria-label={g.name}>
                  <div className="run-head">
                    <h2>
                      <Link href={`/ekubs/${g.id}`}>{g.name}</Link>
                    </h2>
                    <StatusBadge value={g.status} />
                  </div>
                  {r ? (
                    <div className="run-money">
                      <p>
                        <Money value={r.collected} size="lg" /> of <Money value={r.expected} />
                      </p>
                      <progress className="meter" value={r.settledObligations} max={r.totalObligations || 1}>
                        {r.settledObligations} of {r.totalObligations}
                      </progress>
                      <p className="muted">
                        Round {r.roundNumber} · {r.settledObligations} of {r.totalObligations} paid ·{' '}
                        {r.overdueByDeadline ? 'was due' : 'due'} {formatDue(r.contributionDeadline)}
                      </p>
                    </div>
                  ) : (
                    <p className="muted">No round is running.</p>
                  )}
                  <div className="run-foot">
                    <span className={needs.length > 0 ? 'late' : 'muted'}>
                      {needs.length > 0 ? needs.join(' · ') : 'Nothing needs you'}
                    </span>
                    <Link href={`/organizer/${g.id}`}>Payments and reports</Link>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </Async>
    </>
  );
}

const count = (n: number, what: string, rest = '') =>
  `${n} ${what}${n === 1 ? '' : 's'}${rest && ` ${rest}`}`;
