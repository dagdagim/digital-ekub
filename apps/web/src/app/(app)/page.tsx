'use client';

import Link from 'next/link';
import { Action, Async, Card, PageHead, Rows } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';

/** What needs the customer's attention: payments due, payments to confirm, their Ekubs. */
export default function Home() {
  const me = useMe();
  const due = useApi('/api/v1/contributions', { query: { status: 'DUE', limit: 20 } });
  const overdue = useApi('/api/v1/contributions', { query: { status: 'OVERDUE', limit: 20 } });
  const attest = useApi('/api/v1/contribution-records/pending-attestation');
  const ekubs = useApi('/api/v1/ekubs', { query: { limit: 20 } });

  return (
    <>
      <PageHead
        title={`Selam${me.profile?.displayName ? `, ${me.profile.displayName}` : ''}`}
        sub="Your Ekub at a glance"
      />
      <div className="grid-2">
        <Card title="Overdue">
          <Async q={overdue} empty={(d) => d.data.length === 0}>
            {(d) => (
              <Rows
                rows={d.data}
                columns={['group', 'roundNumber', 'totalDue', 'dueAt']}
                href={(r) => `/contributions/${r.id}`}
              />
            )}
          </Async>
        </Card>
        <Card title="Due now">
          <Async q={due} empty={(d) => d.data.length === 0}>
            {(d) => (
              <Rows
                rows={d.data}
                columns={['group', 'roundNumber', 'totalDue', 'dueAt']}
                href={(r) => `/contributions/${r.id}`}
              />
            )}
          </Async>
        </Card>
      </div>
      <Card title="Payments waiting for your confirmation">
        <p className="muted">
          A member recorded a payment made outside the app. Confirm it only if you received the money.
        </p>
        <Async q={attest} empty={(d) => d.length === 0}>
          {(rows) => (
            <div className="stack">
              {rows.map((r) => (
                <div key={r.id} className="card">
                  <Rows
                    rows={[r]}
                    columns={['group', 'roundNumber', 'payer', 'amount', 'method', 'paidAt']}
                  />
                  <Action
                    opKey="POST /api/v1/contribution-records/{id}/attest"
                    params={{ id: r.id }}
                    label={`Confirm or dispute (as ${r.attestAs.toLowerCase()})`}
                  />
                </div>
              ))}
            </div>
          )}
        </Async>
      </Card>
      <Card title="My Ekubs" actions={<Link href="/ekubs">All</Link>}>
        <Async q={ekubs} empty={(d) => d.data.length === 0}>
          {(d) => (
            <Rows
              rows={d.data}
              columns={['name', 'status', 'contribution', 'frequency', 'memberCount']}
              href={(r) => `/ekubs/${r.id}`}
            />
          )}
        </Async>
      </Card>
    </>
  );
}
