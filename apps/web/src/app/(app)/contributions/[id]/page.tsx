'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Action, Async, Card, PageHead, Value } from '@/components/ui';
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
    <Async q={q}>
      {(c) => (
        <>
          <PageHead
            title={`${c.group.name} · round ${c.roundNumber}`}
            back={{ href: '/contributions', label: 'Contributions' }}
            sub={<Value value={c.status} />}
          />
          <div className="grid-2">
            <Card title="Details">
              <Value
                value={{
                  amountDue: c.amountDue,
                  lateFeeDue: c.lateFeeDue,
                  totalDue: c.totalDue,
                  dueAt: c.dueAt,
                  graceEndsAt: c.graceEndsAt,
                  settledAt: c.settledAt,
                  operatingMode: c.operatingMode,
                  settlement: c.settlement,
                  payment: c.payment,
                }}
              />
            </Card>
            <Card title="Pay">
              {c.operatingMode === 'TRACKING' && (
                <p className="muted">
                  This Ekub collects money outside the app. Pay the collector as agreed, then record the
                  payment here; the recipient or organizer confirms it.
                </p>
              )}
              {c.paymentOptions.length > 0 && (
                <p className="muted">
                  Payment options: {c.paymentOptions.map((o) => o.displayName).join(', ')}
                </p>
              )}
              <div className="stack">
                {c.allowedActions
                  .filter((a) => CONTRIBUTION_ACTIONS[a])
                  .map((a) => (
                    <Action
                      key={a}
                      opKey={CONTRIBUTION_ACTIONS[a]!.op}
                      params={{ id }}
                      label={CONTRIBUTION_ACTIONS[a]!.label}
                    />
                  ))}
                {c.allowedActions.includes('VIEW_RECEIPT') && (
                  <button onClick={() => setShowReceipt((s) => !s)}>
                    {showReceipt ? 'Hide receipt' : 'Show receipt'}
                  </button>
                )}
                {c.allowedActions.length === 0 && <p className="muted">Nothing to do here.</p>}
              </div>
            </Card>
          </div>
          {showReceipt && <Receipt id={id} />}
        </>
      )}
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
