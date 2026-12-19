'use client';

import { PaymentResult } from '@/components/results';
import { Action, Async, Card, Money, PageHead, StatusBadge } from '@/components/ui';
import { formatDay, formatDue } from '@/components/ekub';
import { humanizeCode } from '@digital-ekub/web-kit/format';
import { useApi } from '@/lib/api';

const EVERY: Record<string, string> = {
  MONTHLY: 'a month',
  QUARTERLY: 'every three months',
  YEARLY: 'a year',
};

/** The organizer's plan: what it allows, the other plans, and what was paid for them. */
export default function Subscription() {
  const mine = useApi('/api/v1/subscriptions/me');
  const plans = useApi('/api/v1/subscription-plans');
  const invoices = useApi('/api/v1/invoices');
  return (
    <div className="narrow-page">
      <PageHead title="Subscription" />
      <Async q={mine} lines={4}>
        {({ subscription: s, entitlements: e }) => (
          <section className="panel plan" aria-labelledby="plan-title">
            <h2 id="plan-title">{s?.plan.name ?? `${humanizeCode(e.tier)} plan`}</h2>
            <p>
              Run up to <strong>{e.maxActiveGroups} Ekubs</strong> at a time, with up to{' '}
              <strong>{e.maxMembersPerGroup} members</strong> in each.
            </p>
            {s && (
              <>
                <p className="muted">
                  <StatusBadge value={s.status} /> {s.cancelAtPeriodEnd ? 'Ends' : 'Renews'}{' '}
                  {formatDay(s.currentPeriodEnd)}
                </p>
                {!s.cancelAtPeriodEnd && (
                  <Action opKey="POST /api/v1/subscriptions/me/cancel" label="Cancel subscription" />
                )}
              </>
            )}
          </section>
        )}
      </Async>
      <h2 className="part">Plans</h2>
      <Async
        q={plans}
        empty={(d) => d.length === 0}
        emptyState={{
          icon: 'card',
          title: 'No other plans right now',
          body: 'You keep the plan above.',
        }}
      >
        {(rows) => (
          <div className="plans">
            {rows.map((p) => {
              const limits = (p.limits ?? {}) as { maxActiveGroups?: number; maxMembersPerGroup?: number };
              const current = mine.data?.subscription?.plan.id === p.id;
              return (
                <section key={p.id} className="panel plan" aria-label={p.name}>
                  <h3>{p.name}</h3>
                  <p>
                    <Money value={p.price} size="lg" /> {EVERY[p.billingInterval] ?? ''}
                  </p>
                  <p className="muted">
                    {limits.maxActiveGroups && `${limits.maxActiveGroups} Ekubs`}
                    {limits.maxMembersPerGroup && ` · ${limits.maxMembersPerGroup} members in each`}
                  </p>
                  {current ? (
                    <p>
                      <span className="badge gold">Your plan</span>
                    </p>
                  ) : (
                    <Action
                      opKey="POST /api/v1/subscriptions"
                      label={`Choose ${p.name}`}
                      given={{ planId: p.id }}
                      doneText="Payment started."
                      renderResult={(r) => <PaymentResult result={r} />}
                    />
                  )}
                </section>
              );
            })}
          </div>
        )}
      </Async>
      {(invoices.data?.length ?? 0) > 0 && (
        <Card title="Invoices">
          <ul className="list">
            {invoices.data!.map((i) => (
              <li key={i.id} className="list-row no-lead">
                <span className="list-main">
                  <span className="list-title">{i.number}</span>
                  <span className="list-meta">
                    {i.paidAt ? `Paid ${formatDue(i.paidAt)}` : `Due ${formatDue(i.dueAt)}`}
                  </span>
                </span>
                <span className="row-end">
                  <Money value={i.total} />
                  <StatusBadge value={i.status} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
