'use client';

import { useState } from 'react';
import { Async, Card, PageHead, Value } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';

export default function Notifications() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const q = useApi('/api/v1/notifications', { query: { limit: 50, unreadOnly: unreadOnly || undefined } });
  const read = useCommand('post', '/api/v1/notifications/{id}/read', {
    invalidates: ['/api/v1/notifications'],
  });
  const readAll = useCommand('post', '/api/v1/notifications/read-all', {
    invalidates: ['/api/v1/notifications'],
  });
  return (
    <>
      <PageHead title="Notifications" />
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
          <span>Unread only</span>
        </label>
        <button onClick={() => readAll.mutate({})} disabled={readAll.isPending}>
          Mark all as read
        </button>
      </div>
      {(read.error || readAll.error) && <p className="error">{errorText(read.error ?? readAll.error)}</p>}
      <Async q={q} empty={(d) => d.data.length === 0}>
        {(d) => (
          <div className="stack">
            {d.data.map((n) => (
              <Card
                key={n.id}
                title={
                  <>
                    {n.readAt ? '' : '● '}
                    {n.title}
                  </>
                }
                actions={
                  !n.readAt && (
                    <button className="link" onClick={() => read.mutate({ params: { id: n.id } })}>
                      Mark as read
                    </button>
                  )
                }
              >
                <p>{n.body}</p>
                <p className="muted">
                  <Value value={n.createdAt} /> · {n.category}
                </p>
              </Card>
            ))}
          </div>
        )}
      </Async>
    </>
  );
}
