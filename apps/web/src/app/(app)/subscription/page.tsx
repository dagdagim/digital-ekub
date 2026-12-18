'use client';

import { Action, Async, Card, PageHead, Rows, Value } from '@/components/ui';
import { useApi } from '@/lib/api';

export default function Subscription() {
  const mine = useApi('/api/v1/subscriptions/me');
  const plans = useApi('/api/v1/subscription-plans');
  const invoices = useApi('/api/v1/invoices');
  return (
    <>
      <PageHead
        title="Subscription"
        sub="Organizer plans set how many Ekubs you can run and which reports you get."
      />
      <div className="grid-2">
        <Card title="My plan">
          <Async q={mine}>{(m) => <Value value={m} />}</Async>
          <div className="page-actions">
            <Action opKey="POST /api/v1/subscriptions" label="Subscribe or change plan" />
            <Action opKey="POST /api/v1/subscriptions/me/cancel" label="Cancel subscription" />
          </div>
        </Card>
        <Card title="Plans">
          <Async q={plans} empty={(d) => d.length === 0}>
            {(rows) => <Rows rows={rows} columns={['code', 'name', 'tier', 'billingInterval', 'price']} />}
          </Async>
        </Card>
      </div>
      <Card title="Invoices">
        <Async q={invoices} empty={(d) => d.length === 0}>
          {(rows) => (
            <Rows
              rows={rows}
              columns={['number', 'periodStart', 'periodEnd', 'total', 'status', 'dueAt', 'paidAt']}
            />
          )}
        </Async>
      </Card>
    </>
  );
}
