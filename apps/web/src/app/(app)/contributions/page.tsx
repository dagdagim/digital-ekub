'use client';

import { useState } from 'react';
import { Async, PageHead, Rows } from '@/components/ui';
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

export default function Contributions() {
  const [status, setStatus] = useState<Status | ''>('');
  const q = useApi('/api/v1/contributions', { query: { limit: 50, status: status || undefined } });
  return (
    <>
      <PageHead title="Contributions" sub="Everything you owe or have paid, across your Ekubs" />
      <label className="check">
        <span>Status</span>
        <select value={status} onChange={(e) => setStatus(e.target.value as Status | '')}>
          <option value="">all</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <Async q={q} empty={(d) => d.data.length === 0}>
        {(d) => (
          <Rows
            rows={d.data}
            columns={['group', 'roundNumber', 'status', 'totalDue', 'dueAt', 'isLate', 'settledAt']}
            href={(r) => `/contributions/${r.id}`}
          />
        )}
      </Async>
    </>
  );
}
