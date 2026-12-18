'use client';

import Link from 'next/link';
import { Async, Card, PageHead, Rows, Value } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';

/** Organizer home: every Ekub they run, with what is outstanding. */
export default function Organizer() {
  const me = useMe();
  const dashboard = useApi('/api/v1/organizer/dashboard');
  const mine = useApi('/api/v1/ekubs', { query: { role: 'ORGANIZER', limit: 50 } });
  if (!me.capabilities.canOrganize)
    return <p className="muted">Organizer tools are not available for your account.</p>;
  return (
    <>
      <PageHead title="Organizer dashboard" />
      <Card title="Summary">
        <Async q={dashboard}>{(d) => <Value value={d} />}</Async>
      </Card>
      <Card title="Ekubs I organise" actions={<Link href="/ekubs/new">Create an Ekub</Link>}>
        <Async q={mine} empty={(d) => d.data.length === 0}>
          {(d) => (
            <Rows
              rows={d.data}
              columns={['name', 'status', 'contribution', 'memberCount', 'startDate']}
              href={(r) => `/organizer/${r.id}`}
            />
          )}
        </Async>
      </Card>
    </>
  );
}
