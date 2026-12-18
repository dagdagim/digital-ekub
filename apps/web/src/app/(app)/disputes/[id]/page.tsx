'use client';

import { useParams } from 'next/navigation';
import { Action, Async, Card, PageHead, Value } from '@/components/ui';
import { useApi } from '@/lib/api';

export default function Dispute() {
  const { id } = useParams<{ id: string }>();
  const q = useApi('/api/v1/disputes/{id}', { params: { id } });
  return (
    <>
      <PageHead title="Dispute" back={{ href: '/disputes', label: 'Disputes' }} />
      <div className="grid-2">
        <Card title="Case">
          <Async q={q}>{(d) => <Value value={d} />}</Async>
        </Card>
        <Card title="Add to the case">
          <div className="stack">
            <Action opKey="POST /api/v1/disputes/{id}/messages" params={{ id }} label="Send a message" />
            <Action opKey="POST /api/v1/disputes/{id}/evidence" params={{ id }} label="Attach evidence" />
            <Action
              opKey="POST /api/v1/disputes/{id}/withdraw"
              params={{ id }}
              label="Withdraw the dispute"
            />
          </div>
        </Card>
      </div>
    </>
  );
}
