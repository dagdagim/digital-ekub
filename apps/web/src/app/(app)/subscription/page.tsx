'use client';

import { useState } from 'react';
import { MyTransfers, PayByTransfer } from '@/components/PayByTransfer';
import { PlanGrid } from '@/components/PlanCards';
import { Action, Async, Card, Money, Notice, PageHead, StatusBadge } from '@/components/ui';
import { formatDay, formatDue } from '@/components/ekub';
import { formatMoney, humanizeCode } from '@digital-ekub/web-kit/format';
import { useApi } from '@/lib/api';
import { useT } from '@/i18n/I18n';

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
  /** A transfer for this subscription's open invoice is being checked. */
  const waitingTransfer = (subscriptionId: string) =>
    (invoices.data ?? []).some((i) => i.subscriptionId === subscriptionId && checking.has(i.id));
  return (
    <div className="narrow-page">
      <PageHead title={t('Subscription')} />
      <Async q={mine} lines={4}>
        {({ subscription: s, entitlements: e, companyCommission: rate }) => (
          <section className="panel plan" aria-labelledby="plan-title">
            <h2 id="plan-title">{s?.plan.name ?? t('{tier} plan', { tier: humanizeCode(e.tier) })}</h2>
            <p>
              {t('Run up to {groups} Ekubs at a time, with up to {members} members in each.', {
                groups: e.maxActiveGroups,
                members: e.maxMembersPerGroup,
              })}
            </p>
            {e.maxPotPerRound && (
              <p>
                {t('Each round’s pot can be up to {pot} when members pay you or each winner.', {
                  pot: formatMoney(e.maxPotPerRound),
                })}
              </p>
            )}
            {rate && (
              <p>
                {t('Ekubs paid through Digital Ekub’s account: {rate} commission on each pot.', {
                  rate: rate.label,
                })}
              </p>
            )}
            {s && s.status === 'PENDING' && (
              <Notice tone="warn" role="status">
                {waitingTransfer(s.id)
                  ? t(
                      'We are checking your transfer. {plan} starts when it is confirmed, and its time counts from that day.',
                      {
                        plan: s.plan.name,
                      },
                    )
                  : t('{plan} starts when it is paid, and its time counts from that day.', {
                      plan: s.plan.name,
                    })}
              </Notice>
            )}
            {s && s.status !== 'PENDING' && (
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
        {(rows) => <PlanGrid plans={rows} sub={mine.data?.subscription ?? null} />}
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
