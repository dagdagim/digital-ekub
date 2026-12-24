'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { EVIDENCE, formatDue } from '@/components/ekub';
import { PaymentResult } from '@/components/results';
import { Action, Async, Card, Icon, Money, Notice, PageHead, StatusBadge } from '@/components/ui';
import { useApi } from '@/lib/api';
import { CONTRIBUTION_ACTIONS } from '@/lib/operations';
import { useT } from '@/i18n/I18n';

/** One payment: how much, by when, and paying it or saying how it was paid. */
export default function Contribution() {
  const { id } = useParams<{ id: string }>();
  const t = useT();
  const q = useApi(
    '/api/v1/contributions/{id}',
    { params: { id } },
    {
      // While a provider payment is in flight, follow it until it settles or fails.
      refetchInterval: (query) => (query.state.data?.status === 'PROCESSING' ? 4000 : false),
    },
  );
  const [showReceipt, setShowReceipt] = useState(false);
  return (
    <div className="narrow-page">
      <Async q={q} lines={6}>
        {(c) => {
          const actions = c.allowedActions.filter((a) => CONTRIBUTION_ACTIONS[a]);
          const hasLateFee = !/^0+(\.0+)?$/.test(c.lateFeeDue.amount);
          const late = !c.settledAt && (c.isLate || c.status === 'OVERDUE');
          return (
            <>
              <PageHead
                title={t('Round {n}', { n: c.roundNumber })}
                back={{ href: '/contributions', label: t('Payments') }}
                sub={<Link href={`/ekubs/${c.group.id}`}>{c.group.name}</Link>}
              />
              <section className={c.settledAt ? 'panel paid' : 'sun now'} aria-labelledby="amount-title">
                <h2 id="amount-title">
                  {c.settledAt ? t('You paid') : late ? t('You are late with') : t('You pay')}
                </h2>
                <Money value={c.totalDue} size="xl" />
                <p>
                  {c.settledAt
                    ? t('On {date}', { date: formatDue(c.settledAt) })
                    : late
                      ? t('It was due {date}', { date: formatDue(c.dueAt) })
                      : t('Before {date}. It counts as late after {grace}.', {
                          date: formatDue(c.dueAt),
                          grace: formatDue(c.graceEndsAt),
                        })}
                  {hasLateFee && (
                    <>
                      {' '}
                      {t('Includes a late fee of')} <Money value={c.lateFeeDue} />.
                    </>
                  )}
                </p>
                {c.settlement && (
                  <p>
                    <StatusBadge value={c.settlement.status} />{' '}
                    {t(EVIDENCE[c.settlement.evidenceClass] ?? '')}
                  </p>
                )}
                {c.allowedActions.includes('VIEW_RECEIPT') && (
                  <button onClick={() => setShowReceipt((s) => !s)} aria-expanded={showReceipt}>
                    <Icon name="receipt" /> {showReceipt ? t('Hide receipt') : t('Show receipt')}
                  </button>
                )}
              </section>
              {showReceipt && <Receipt id={id} />}
              {c.status === 'PROCESSING' && (
                <Notice tone="info">{t('Your payment is on its way. This page updates by itself.')}</Notice>
              )}
              {!c.settledAt && actions.length > 0 && (
                <Card
                  title={c.operatingMode === 'TRACKING' ? t('How to pay') : t('Pay')}
                  description={
                    c.operatingMode === 'TRACKING'
                      ? t(
                          'Give or send the money to the person who collects it, as your Ekub agreed. Then say so here, and they confirm they received it.',
                        )
                      : undefined
                  }
                >
                  <div className="stack tight fit">
                    {actions.map((a, i) => (
                      <Action
                        key={a}
                        opKey={CONTRIBUTION_ACTIONS[a]!.op}
                        params={{ id }}
                        label={t(CONTRIBUTION_ACTIONS[a]!.label)}
                        primary={i === 0}
                        doneText={a === 'PAY' ? t('Payment started.') : t('Saved. We asked them to confirm.')}
                        copy={
                          a === 'PAY' && c.paymentOptions.length > 0
                            ? {
                                fields: {
                                  providerCode: {
                                    label: t('Pay with'),
                                    options: c.paymentOptions.map(
                                      (o) => [o.providerCode, o.displayName] as const,
                                    ),
                                  },
                                },
                              }
                            : undefined
                        }
                        renderResult={a === 'PAY' ? (r) => <PaymentResult result={r} /> : undefined}
                      />
                    ))}
                  </div>
                </Card>
              )}
            </>
          );
        }}
      </Async>
    </div>
  );
}

/** The receipt, laid out like the slip a member would keep. */
function Receipt({ id }: { id: string }) {
  const t = useT();
  const q = useApi('/api/v1/contributions/{id}/receipt', { params: { id } });
  return (
    <section className="slip" aria-label={t('Receipt')}>
      <Async q={q}>
        {(r) => (
          <>
            <div className="slip-head">
              <strong>Digital Ekub</strong>
              <span className="mono">{r.receiptNumber}</span>
            </div>
            <Money value={r.amount} size="xl" />
            <dl className="slip-lines">
              <Line name={t('Paid by')}>{r.payer}</Line>
              <Line name={t('Ekub')}>{r.group.name}</Line>
              <Line name={t('Round')}>{r.roundNumber}</Line>
              <Line name={t('Date')}>
                {r.paidAtEthiopian}
                <br />
                {formatDue(r.paidAt)}
              </Line>
              {r.method && <Line name={t('Paid with')}>{r.method.replace(/_/g, ' ').toLowerCase()}</Line>}
              {r.paymentReference && <Line name={t('Reference')}>{r.paymentReference}</Line>}
              <Line name={t('Proof')}>{t(EVIDENCE[r.evidenceClass] ?? r.evidenceClass)}</Line>
            </dl>
          </>
        )}
      </Async>
    </section>
  );
}

function Line({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
