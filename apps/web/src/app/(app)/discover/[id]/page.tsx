'use client';

import { useParams } from 'next/navigation';
import { Action, Async, Card, PageHead, Value } from '@/components/ui';
import { useApi } from '@/lib/api';

export default function DiscoverItem() {
  const { id } = useParams<{ id: string }>();
  const ekub = useApi('/api/v1/discovery/ekubs/{id}', { params: { id } });
  const eligibility = useApi('/api/v1/discovery/ekubs/{id}/eligibility', { params: { id } });
  return (
    <>
      <PageHead title="Public Ekub" back={{ href: '/discover', label: 'Discover' }} />
      <div className="grid-2">
        <Card title="About">
          <Async q={ekub}>{(e) => <Value value={e} />}</Async>
        </Card>
        <Card title="Can I join?">
          <Async q={eligibility}>
            {(e) => (
              <>
                <Value value={e} />
                <Action opKey="POST /api/v1/ekubs/{id}/applications" params={{ id }} label="Ask to join" />
              </>
            )}
          </Async>
        </Card>
      </div>
    </>
  );
}
