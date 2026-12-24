'use client';

import Link from 'next/link';
import { Async, EmptyState, Icon, Money, PageHead, StatusBadge } from '@/components/ui';
import { formatDue } from '@/components/ekub';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';
import { useT, type T } from '@/i18n/I18n';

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
  const t = useT();
  const q = useApi('/api/v1/organizer/dashboard');
  if (!me.capabilities.canOrganize)
    return (
      <EmptyState
        icon="briefcase"
        title={t('Verify your ID to organise')}
        body={t('An organizer is responsible for other people’s money, so we check who they are first.')}
        action={
          <Link href="/profile" className="button primary">
            {t('Verify my ID')}
          </Link>
        }
      />
    );
  return (
    <>
      <PageHead
        title={t('Organise')}
        actions={
          <Link href="/ekubs/new" className="button primary">
            <Icon name="plus" /> {t('Create an Ekub')}
          </Link>
        }
      />
      <Async
        q={q}
        lines={6}
        empty={(d) => (d as Dashboard | null)?.groups.length === 0}
        emptyState={{
          icon: 'briefcase',
          title: t('You do not organise an Ekub yet'),
          body: t('Create one, invite the people you trust, and start when it is full.'),
        }}
      >
        {(d) => (
          <div className="runs">
            {(d as unknown as Dashboard).groups.map((g) => {
              const r = g.currentRound;
              const needs = [
                g.outstanding.overdueCount > 0 &&
                  plural(t, g.outstanding.overdueCount, '1 late payment', '{n} late payments'),
                g.pendingApplications > 0 &&
                  plural(t, g.pendingApplications, '1 join request', '{n} join requests'),
                g.pendingPayouts > 0 &&
                  plural(t, g.pendingPayouts, '1 payout to finish', '{n} payouts to finish'),
                g.openDisputes > 0 && plural(t, g.openDisputes, '1 open dispute', '{n} open disputes'),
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
                        <Money value={r.collected} size="lg" /> {t('of')} <Money value={r.expected} />
                      </p>
                      <progress className="meter" value={r.settledObligations} max={r.totalObligations || 1}>
                        {t('{n} of {total}', { n: r.settledObligations, total: r.totalObligations })}
                      </progress>
                      <p className="muted">
                        {t('Round {n}', { n: r.roundNumber })} ·{' '}
                        {t('{n} of {total} paid', { n: r.settledObligations, total: r.totalObligations })} ·{' '}
                        {t(r.overdueByDeadline ? 'was due {date}' : 'due {date}', {
                          date: formatDue(r.contributionDeadline),
                        })}
                      </p>
                    </div>
                  ) : (
                    <p className="muted">{t('No round is running.')}</p>
                  )}
                  <div className="run-foot">
                    <span className={needs.length > 0 ? 'late' : 'muted'}>
                      {needs.length > 0 ? needs.join(' · ') : t('Nothing needs you')}
                    </span>
                    <Link href={`/organizer/${g.id}`}>{t('Payments and reports')}</Link>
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

const plural = (t: T, n: number, one: string, many: string) => (n === 1 ? t(one) : t(many, { n }));
