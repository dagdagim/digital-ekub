'use client';

import { useParams } from 'next/navigation';
import { Action, Async, Card, PageHead, Value } from '@/components/ui';
import { useApi } from '@/lib/api';
import { PAYOUT_ACTIONS } from '@/lib/operations';

export default function Payout() {
  const { id } = useParams<{ id: string }>();
  const q = useApi('/api/v1/payouts/{id}', { params: { id } });
  return (
    <Async q={q}>
      {(p) => (
        <>
          <PageHead
            title={`Payout · round ${p.roundNumber}`}
            back={{ href: `/ekubs/${p.groupId}`, label: 'Ekub' }}
            sub={<Value value={p.status} />}
          />
          <div className="grid-2">
            <Card title="Details">
              <Value value={p} />
            </Card>
            <Card title="What you can do">
              <div className="stack">
                {p.allowedActions
                  .filter((a) => PAYOUT_ACTIONS[a])
                  .map((a) => (
                    <Action
                      key={a}
                      opKey={PAYOUT_ACTIONS[a]!.op}
                      params={{ id }}
                      label={PAYOUT_ACTIONS[a]!.label}
                    />
                  ))}
                {p.allowedActions.length === 0 && <p className="muted">Nothing to do here.</p>}
              </div>
            </Card>
          </div>
        </>
      )}
    </Async>
  );
}
