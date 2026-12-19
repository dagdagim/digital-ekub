'use client';

import { useState } from 'react';
import { formatDue } from '@/components/ekub';
import { Async, Card, Icon, Notice, PageHead, Segmented } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';

const CATEGORY: Record<string, string> = {
  SECURITY: 'Security',
  PAYMENT: 'Payment',
  ROUND: 'Round',
  GROUP: 'Ekub',
  MARKETING: 'News',
};

export default function Notifications() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const q = useApi('/api/v1/notifications', { query: { limit: 50, unreadOnly: unreadOnly || undefined } });
  const read = useCommand('post', '/api/v1/notifications/{id}/read', {
    invalidates: ['/api/v1/notifications'],
  });
  const readAll = useCommand('post', '/api/v1/notifications/read-all', {
    invalidates: ['/api/v1/notifications'],
  });
  const unread = q.data?.unreadCount ?? 0;
  return (
    <div className="narrow-page">
      <PageHead
        title="Notifications"
        sub={unread > 0 ? `${unread} unread` : 'You are up to date.'}
        actions={
          <button onClick={() => readAll.mutate({})} disabled={readAll.isPending || unread === 0}>
            <Icon name="check" /> Mark all as read
          </button>
        }
      />
      <div className="toolbar">
        <Segmented
          label="Show"
          value={unreadOnly ? 'unread' : 'all'}
          onChange={(k) => setUnreadOnly(k === 'unread')}
          options={[
            { key: 'all', label: 'All' },
            { key: 'unread', label: 'Unread' },
          ]}
        />
      </div>
      {(read.error || readAll.error) && (
        <Notice tone="bad" role="alert">
          {errorText(read.error ?? readAll.error)}
        </Notice>
      )}
      <Card>
        <Async
          q={q}
          lines={5}
          empty={(d) => d.data.length === 0}
          emptyState={{
            icon: 'bell',
            title: unreadOnly ? 'No unread notifications' : 'No notifications yet',
            body: 'Payment reminders, round results and messages from your Ekubs appear here.',
          }}
        >
          {(d) => (
            <ul className="list">
              {d.data.map((n) => (
                <li key={n.id} className={`notif ${n.readAt ? '' : 'unread'}`}>
                  <span className="notif-dot" aria-hidden="true" />
                  <div>
                    <div className="notif-title">
                      {!n.readAt && <span className="sr-only">Unread: </span>}
                      {n.title}
                    </div>
                    <p className="notif-body">{n.body}</p>
                    <span className="notif-meta">
                      {CATEGORY[n.category] ?? n.category} · {formatDue(n.createdAt)}
                    </span>
                  </div>
                  {!n.readAt && (
                    <button className="small ghost" onClick={() => read.mutate({ params: { id: n.id } })}>
                      Mark as read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Async>
      </Card>
    </div>
  );
}
