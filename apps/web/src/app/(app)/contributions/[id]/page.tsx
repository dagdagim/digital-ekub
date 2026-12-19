'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { formatDue } from '@/components/ekub';
import { Action, Async, Card, Icon, Money, Notice, PageHead, StatusBadge, Value } from '@/components/ui';
import { useApi } from '@/lib/api';
import { CONTRIBUTION_ACTIONS } from '@/lib/operations';

/** One contribution: what is due, how it was settled, and paying or recording a payment. */
export default function Contribution() {
  const { id } = useParams<{ id: string }>();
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
    <Async q={q} lines={6}>
      {(c) => {
        const actions = c.allowedActions.filter((a) => CONTRIBUTION_ACTIONS[a]);
        const hasLateFee = c.lateFeeDue.amount !== '0.00' && c.lateFeeDue.amount !== '0';
        return (
          <>
            <PageHead
              title={`${c.group.name} · round ${c.roundNumber}`}
              back={{ href: '/contributions', label: 'Contributions' }}
              meta={
                <>
                  <StatusBadge value={c.status} />
                  <span>{c.settledAt ? `Paid ${formatDue(c.settledAt)}` : `Due ${formatDue(c.dueAt)}`}</span>
                </>
              }
            />
            <div className="split">
              <Card title="Amount">
                <div className="due-hero">
                  <span className="stat-label">{c.settledAt ? 'Paid' : 'Total to pay'}</span>
                  <Money value={c.totalDue} size="xl" />
                </div>
                <dl className="fields">
                  <div className="field">
                    <dt>Contribution</dt>
                    <dd>
                      <Money value={c.amountDue} />
                    </dd>
                  </div>
                  {hasLateFee && (
                    <div className="field">
                      <dt>Late fee</dt>
                      <dd>
                        <Money value={c.lateFeeDue} />
                      </dd>
                    </div>
                  )}
                  <div className="field">
                    <dt>Deadline</dt>
                    <dd>{formatDue(c.dueAt)}</dd>
                  </div>
                  <div className="field">
                    <dt>Grace period ends</dt>
                    <dd>{formatDue(c.graceEndsAt)}</dd>
                  </div>
                  {c.settlement && (
                    <div className="field">
                      <dt>Settlement</dt>
                      <dd>
                        <Value value={c.settlement} />
                      </dd>
                    </div>
                  )}
                  {c.payment && (
                    <div className="field">
                      <dt>Payment</dt>
                      <dd>
                        <Value value={c.payment} />
                      </dd>
                    </div>
                  )}
                </dl>
              </Card>
              <Card title={c.settledAt ? 'Receipt' : 'Pay'}>
                {c.operatingMode === 'TRACKING' && !c.settledAt && (
                  <Notice tone="plain">
                    This Ekub collects money outside the app. Pay the collector as agreed, then record the
                    payment here; the recipient or organizer confirms it.
                  </Notice>
                )}
                {c.paymentOptions.length > 0 && (
                  <p className="hint">
                    Payment options: {c.paymentOptions.map((o) => o.displayName).join(', ')}
                  </p>
                )}
                <div className="stack tight">
                  {actions.map((a, i) => (
                    <Action
                      key={a}
                      opKey={CONTRIBUTION_ACTIONS[a]!.op}
                      params={{ id }}
                      label={CONTRIBUTION_ACTIONS[a]!.label}
                      primary={i === 0}
                    />
                  ))}
                  {c.allowedActions.includes('VIEW_RECEIPT') && (
                    <button onClick={() => setShowReceipt((s) => !s)} aria-expanded={showReceipt}>
                      <Icon name="receipt" /> {showReceipt ? 'Hide receipt' : 'Show receipt'}
                    </button>
                  )}
                  {c.allowedActions.length === 0 && <p className="muted">Nothing to do here.</p>}
                </div>
              </Card>
            </div>
            {showReceipt && <Receipt id={id} />}
          </>
        );
      }}
    </Async>
  );
}

function Receipt({ id }: { id: string }) {
  const q = useApi('/api/v1/contributions/{id}/receipt', { params: { id } });
  return (
    <Card title="Receipt">
      <Async q={q}>{(r) => <Value value={r} />}</Async>
    </Card>
  );
}
