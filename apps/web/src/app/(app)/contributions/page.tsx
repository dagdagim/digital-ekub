'use client';

import { useState } from 'react';
import { ObligationRow } from '@/components/ekub';
import { Async, Card, Money, PageHead, Segmented } from '@/components/ui';
import { sumMoney } from '@digital-ekub/web-kit/format';
import { useApi } from '@/lib/api';

type View = 'open' | 'next' | 'paid';
const STATUSES: Record<View, string[]> = {
  open: ['DUE', 'OVERDUE', 'PROCESSING', 'DEFAULTED'],
  next: ['SCHEDULED'],
  paid: ['SETTLED', 'WAIVED', 'CANCELLED'],
};
const EMPTY: Record<View, { title: string; body: string }> = {
  open: { title: 'Nothing to pay now', body: 'We remind you before the next round starts.' },
  next: { title: 'No payments coming up', body: 'They appear when one of your Ekubs starts.' },
  paid: { title: 'No payments yet', body: 'Every round you pay is kept here with its receipt.' },
};

/** Everything the customer owes or has paid, across all their Ekubs. */
export default function Payments() {
  const [view, setView] = useState<View>('open');
  const q = useApi('/api/v1/contributions', { query: { limit: 100 } });
  const open = (q.data?.data ?? []).filter((o) => STATUSES.open.includes(o.status));
  const total = open.length > 1 ? sumMoney(open.map((o) => o.totalDue)) : null;
  return (
    <div className="narrow-page">
      <PageHead title="Payments" />
      <div className="toolbar">
        <Segmented
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { key: 'open', label: 'To pay' },
            { key: 'next', label: 'Coming up' },
            { key: 'paid', label: 'Paid' },
          ]}
        />
        {view === 'open' && total && (
          <span className="toolbar-sum">
            <Money value={total} /> in all
          </span>
        )}
      </div>
      <Card>
        <Async
          q={q}
          lines={5}
          empty={(d) => !d.data.some((o) => STATUSES[view].includes(o.status))}
          emptyState={{ icon: 'coins', ...EMPTY[view] }}
        >
          {(d) => (
            <ul className="list">
              {d.data
                .filter((o) => STATUSES[view].includes(o.status))
                .sort((a, b) => (view === 'paid' ? -1 : 1) * a.dueAt.localeCompare(b.dueAt))
                .map((o) => (
                  <li key={o.id}>
                    <ObligationRow o={o} />
                  </li>
                ))}
            </ul>
          )}
        </Async>
      </Card>
    </div>
  );
}
