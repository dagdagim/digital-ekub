'use client';

import { Async, PageHead, Rows } from '@/components/ui';
import { useApi } from '@/lib/api';

/** Public Ekubs open to join (only when public Ekub is enabled, docs/17 D-03). */
export default function Discover() {
  const q = useApi('/api/v1/discovery/ekubs', { query: { limit: 50 } });
  return (
    <>
      <PageHead title="Discover" sub="Public Ekubs with open places" />
      <Async q={q} empty={(d) => d.data.length === 0}>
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
    </>
  );
}
