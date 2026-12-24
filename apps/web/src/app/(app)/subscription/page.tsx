'use client';

import { useState } from 'react';
import { PaymentResult } from '@/components/results';
import { MyTransfers, PayByTransfer } from '@/components/PayByTransfer';
import { Action, Async, Card, Money, Notice, PageHead, StatusBadge } from '@/components/ui';
import { formatDay, formatDue } from '@/components/ekub';
import { humanizeCode } from '@digital-ekub/web-kit/format';
import { errorText, useApi, useCommand } from '@/lib/api';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

const EVERY: Record<string, string> = {
  MONTHLY: msg('a month'),
  QUARTERLY: msg('every three months'),
  YEARLY: msg('a year'),
};

/** The organizer's plan: what it allows, the other plans, and what was paid for them. */
export default function Subscription() {
  const t = useT();
  const mine = useApi('/api/v1/subscriptions/me');
  const plans = useApi('/api/v1/subscription-plans');
  const invoices = useApi('/api/v1/invoices');
  const transfers = useApi('/api/v1/manual-payments');
  const checking = new Set(
    (transfers.data?.data ?? []).filter((x) => x.status === 'PENDING').map((x) => x.targetId),
  );
  return (
    <div className="narrow-page">
      <PageHead title={t('Subscription')} />
      <Async q={mine} lines={4}>
        {({ subscription: s, entitlements: e }) => (
          <section className="panel plan" aria-labelledby="plan-title">
            <h2 id="plan-title">{s?.plan.name ?? t('{tier} plan', { tier: humanizeCode(e.tier) })}</h2>
            <p>
              {t('Run up to {groups} Ekubs at a time, with up to {members} members in each.', {
                groups: e.maxActiveGroups,
                members: e.maxMembersPerGroup,
              })}
            </p>
            {s && (
              <>
                <p className="muted">
                  <StatusBadge value={s.status} />{' '}
                  {t(s.cancelAtPeriodEnd ? 'Ends {date}' : 'Renews {date}', {
                    date: formatDay(s.currentPeriodEnd),
                  })}
                </p>
                {!s.cancelAtPeriodEnd && (
                  <Action opKey="POST /api/v1/subscriptions/me/cancel" label={t('Cancel subscription')} />
                )}
              </>
            )}
          </section>
        )}
      </Async>
      <h2 className="part">{t('Plans')}</h2>
      <Async
        q={plans}
        empty={(d) => d.length === 0}
        emptyState={{
          icon: 'card',
          title: t('No other plans right now'),
          body: t('You keep the plan above.'),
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
                    <Money value={p.price} size="lg" /> {t(EVERY[p.billingInterval] ?? '')}
                  </p>
                  <p className="muted">
                    {limits.maxActiveGroups && t('{n} Ekubs', { n: limits.maxActiveGroups })}
                    {limits.maxMembersPerGroup &&
                      ` · ${t('{n} members in each', { n: limits.maxMembersPerGroup })}`}
                  </p>
                  {current ? (
                    <p>
                      <span className="badge gold">{t('Your plan')}</span>
                    </p>
                  ) : (
                    <>
                      <Action
                        opKey="POST /api/v1/subscriptions"
                        label={t('Choose {name}', { name: p.name })}
                        given={{ planId: p.id }}
                        doneText={t('Payment started.')}
                        renderResult={(r) => <PaymentResult result={r} />}
                      />
                      <ByTransfer planId={p.id} />
                    </>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </Async>
      {(invoices.data?.length ?? 0) > 0 && (
        <Card title={t('Invoices')}>
          <ul className="list">
            {invoices.data!.map((i) => (
              <li key={i.id} className="list-row no-lead">
                <span className="list-main">
                  <span className="list-title">{i.number}</span>
                  <span className="list-meta">
                    {i.paidAt
                      ? t('Paid {date}', { date: formatDue(i.paidAt) })
                      : t('Due {date}', { date: formatDue(i.dueAt) })}
                  </span>
                </span>
                <span className="row-end">
                  <Money value={i.total} />
                  {checking.has(i.id) ? (
                    <span className="badge warn">{t('Being checked')}</span>
                  ) : (
                    <StatusBadge value={i.status} />
                  )}
                </span>
                {i.status === 'OPEN' && !checking.has(i.id) && <SentIt invoiceId={i.id} total={i.total} />}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <MyTransfers />
    </div>
  );
}

/** A plan paid by bank or wallet transfer: the invoice, where to send it, then "I sent it". */
function ByTransfer({ planId }: { planId: string }) {
  const t = useT();
  const start = useCommand('post', '/api/v1/subscriptions/by-transfer', {
    invalidates: ['/api/v1/invoices', '/api/v1/subscriptions/me'],
  });
  if (start.data) {
    return (
      <PayByTransfer
        purpose="SUBSCRIPTION_INVOICE"
        targetId={start.data.invoice.id}
        amount={start.data.invoice.total}
        accounts={start.data.payTo}
      />
    );
  }
  return (
    <>
      <button
        type="button"
        className={`link ${start.isPending ? 'busy' : ''}`}
        disabled={start.isPending}
        onClick={() => start.mutate({ body: { planId } })}
      >
        {t('Pay by bank transfer instead')}
      </button>
      {start.error && (
        <Notice tone="bad" role="alert">
          {errorText(start.error)}
        </Notice>
      )}
    </>
  );
}

/** An open invoice: "I sent it" for a transfer already made. */
function SentIt({ invoiceId, total }: { invoiceId: string; total: { amount: string; currency: string } }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className="row-panel">
        <button type="button" className="small" onClick={() => setOpen(true)}>
          {t('I paid by transfer')}
        </button>
      </div>
    );
  }
  return (
    <div className="row-panel">
      <PayByTransfer purpose="SUBSCRIPTION_INVOICE" targetId={invoiceId} amount={total} />
    </div>
  );
}
