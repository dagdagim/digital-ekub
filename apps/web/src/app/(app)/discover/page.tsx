'use client';

import Link from 'next/link';
import { ApiError } from '@digital-ekub/web-kit/client';
import { Async, EmptyState, Icon, PageHead, Rows } from '@/components/ui';
import { useApi } from '@/lib/api';

/** Public Ekubs open to join (only when public Ekub is enabled, docs/17 D-03). */
export default function Discover() {
  const q = useApi('/api/v1/discovery/ekubs', { query: { limit: 50 } });
  // Switched off is a product state, not a failure: say so, and show the way that works.
  const off = q.error instanceof ApiError && q.error.problem.code === 'PUBLIC_EKUB_DISABLED';
  return (
    <>
      <PageHead title="Discover" sub="Public Ekubs with open places" />
      {off ? (
        <div className="card">
          <EmptyState
            icon="compass"
            title="Public Ekubs are not open yet"
            body="For now you join an Ekub with an invitation code from its organizer. Public groups will be listed here when they open."
            action={
              <Link href="/invitations" className="button primary small">
                <Icon name="key" /> Join with a code
              </Link>
            }
          />
        </div>
      ) : (
        <Async
          q={q}
          empty={(d) => d.data.length === 0}
          emptyState={{
            icon: 'compass',
            title: 'No public Ekubs with open places',
            body: 'Check back soon, or join one with an invitation code.',
          }}
        >
          {(d) => (
            <Rows
              rows={d.data}
              columns={[
                'name',
                'organizer',
                'contribution',
                'frequency',
                'availableSlots',
                'startDate',
                'verificationStatus',
              ]}
              href={(r) => `/discover/${r.id}`}
            />
          )}
        </Async>
      )}
    </>
  );
}
