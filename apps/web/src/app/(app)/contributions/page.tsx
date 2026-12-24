'use client';

import { useState } from 'react';
import { ObligationRow } from '@/components/ekub';
import { Async, Card, Money, PageHead, Segmented } from '@/components/ui';
import { sumMoney } from '@digital-ekub/web-kit/format';
import { useApi } from '@/lib/api';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

type View = 'open' | 'next' | 'paid';
const STATUSES: Record<View, string[]> = {
  open: ['DUE', 'OVERDUE', 'PROCESSING', 'DEFAULTED'],
  next: ['SCHEDULED'],
  paid: ['SETTLED', 'WAIVED', 'CANCELLED'],
};
const EMPTY: Record<View, { title: string; body: string }> = {
  open: { title: msg('Nothing to pay now'), body: msg('We remind you before the next round starts.') },
  next: { title: msg('No payments coming up'), body: msg('They appear when one of your Ekubs starts.') },
  paid: { title: msg('No payments yet'), body: msg('Every round you pay is kept here with its receipt.') },
};

/** Everything the customer owes or has paid, across all their Ekubs. */
export default function Payments() {
  const t = useT();
  const [view, setView] = useState<View>('open');
  const q = useApi('/api/v1/contributions', { query: { limit: 100 } });
  const open = (q.data?.data ?? []).filter((o) => STATUSES.open.includes(o.status));
  const total = open.length > 1 ? sumMoney(open.map((o) => o.totalDue)) : null;
  return (
    <div className="narrow-page">
      <PageHead title={t('Payments')} />
      <div className="toolbar">
        <Segmented
          label={t('Show')}
          value={view}
          onChange={setView}
          options={[
            { key: 'open', label: t('To pay') },
            { key: 'next', label: t('Coming up') },
            { key: 'paid', label: t('Paid') },
          ]}
        />
        {view === 'open' && total && (
          <span className="toolbar-sum">
            <Money value={total} /> {t('in all')}
          </span>
        )}
      </div>
      <Card>
        <Async
          q={q}
          lines={5}
          empty={(d) => !d.data.some((o) => STATUSES[view].includes(o.status))}
          emptyState={{ icon: 'coins', title: t(EMPTY[view].title), body: t(EMPTY[view].body) }}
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
