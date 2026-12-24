'use client';

import { useState } from 'react';
import { formatDue } from '@/components/ekub';
import { Async, Card, Icon, Notice, PageHead, Segmented } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

const CATEGORY: Record<string, string> = {
  SECURITY: msg('Security'),
  PAYMENT: msg('Payment'),
  ROUND: msg('Round'),
  GROUP: msg('Ekub'),
  MARKETING: msg('News'),
};

export default function Notifications() {
  const t = useT();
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
        title={t('Notifications')}
        sub={unread > 0 ? t('{n} unread', { n: unread }) : t('You are up to date.')}
        actions={
          <button onClick={() => readAll.mutate({})} disabled={readAll.isPending || unread === 0}>
            <Icon name="check" /> {t('Mark all as read')}
          </button>
        }
      />
      <div className="toolbar">
        <Segmented
          label={t('Show')}
          value={unreadOnly ? 'unread' : 'all'}
          onChange={(k) => setUnreadOnly(k === 'unread')}
          options={[
            { key: 'all', label: t('All') },
            { key: 'unread', label: t('Unread') },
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
            title: unreadOnly ? t('No unread notifications') : t('No notifications yet'),
            body: t('Payment reminders, round results and messages from your Ekubs appear here.'),
          }}
        >
          {(d) => (
            <ul className="list">
              {d.data.map((n) => (
                <li key={n.id} className={`notif ${n.readAt ? '' : 'unread'}`}>
                  <span className="notif-dot" aria-hidden="true" />
                  <div>
                    <div className="notif-title">
                      {!n.readAt && <span className="sr-only">{t('Unread:')} </span>}
                      {n.title}
                    </div>
                    <p className="notif-body">{n.body}</p>
                    <span className="notif-meta">
                      {t(CATEGORY[n.category] ?? n.category)} · {formatDue(n.createdAt)}
                    </span>
                  </div>
                  {!n.readAt && (
                    <button className="small ghost" onClick={() => read.mutate({ params: { id: n.id } })}>
                      {t('Mark as read')}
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
