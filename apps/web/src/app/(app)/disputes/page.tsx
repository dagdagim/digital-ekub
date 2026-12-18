'use client';

import { useRouter } from 'next/navigation';
import { Action, Async, Card, PageHead, Value } from '@/components/ui';
import { useApi } from '@/lib/api';

export default function Disputes() {
  const router = useRouter();
  const q = useApi('/api/v1/disputes', { query: { limit: 50 } });
  return (
    <>
      <PageHead
        title="Disputes"
        sub="Raise a problem with a payment, payout or Ekub. Our team reviews every case."
      />
      <div className="page-actions">
        <Action
          opKey="POST /api/v1/disputes"
          label="Open a dispute"
          onDone={(r) => {
            const id = (r as { id?: string } | null)?.id;
            if (id) router.push(`/disputes/${id}`);
          }}
        />
      </div>
      <Card title="My disputes">
        <Async q={q}>{(d) => <Value value={d} />}</Async>
      </Card>
    </>
  );
}
