'use client';

import { useState } from 'react';
import { ObligationRow } from '@/components/ekub';
import { Async, Card, PageHead } from '@/components/ui';
import { useApi } from '@/lib/api';

const STATUSES = [
  'DUE',
  'OVERDUE',
  'SCHEDULED',
  'PROCESSING',
  'SETTLED',
  'DEFAULTED',
  'WAIVED',
  'CANCELLED',
] as const;
type Status = (typeof STATUSES)[number];

const LABEL: Record<Status, string> = {
  DUE: 'Due',
  OVERDUE: 'Overdue',
  SCHEDULED: 'Scheduled',
  PROCESSING: 'Processing',
  SETTLED: 'Paid',
  DEFAULTED: 'Defaulted',
  WAIVED: 'Waived',
  CANCELLED: 'Cancelled',
};

export default function Contributions() {
  const [status, setStatus] = useState<Status | ''>('');
  const q = useApi('/api/v1/contributions', { query: { limit: 50, status: status || undefined } });
  return (
    <>
      <PageHead title="Contributions" sub="Everything you owe or have paid, across your Ekubs." />
      <div className="toolbar">
        <div className="field inline-field">
          <div className="field-label">
            <label htmlFor="contrib-status">Status</label>
          </div>
          <select
            id="contrib-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as Status | '')}
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Card>
        <Async
          q={q}
          lines={5}
          empty={(d) => d.data.length === 0}
          emptyState={{
            icon: 'coins',
            title: status ? `No ${LABEL[status].toLowerCase()} contributions` : 'No contributions yet',
            body: 'Contributions appear when a round of one of your Ekubs opens.',
          }}
        >
          {(d) => (
            <ul className="list">
              {d.data.map((o) => (
                <li key={o.id}>
                  <ObligationRow o={o} />
                </li>
              ))}
            </ul>
          )}
        </Async>
      </Card>
    </>
  );
}
