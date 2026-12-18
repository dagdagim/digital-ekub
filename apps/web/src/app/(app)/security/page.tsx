'use client';

import { Async, Card, PageHead, Rows } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';

/** Where the account is signed in. Ending sessions asks for the PIN. */
export default function Security() {
  const sessions = useApi('/api/v1/auth/sessions');
  const devices = useApi('/api/v1/auth/devices');
  const endSession = useCommand('delete', '/api/v1/auth/sessions/{id}', {
    invalidates: ['/api/v1/auth/sessions'],
  });
  const forget = useCommand('delete', '/api/v1/auth/devices/{id}', { invalidates: ['/api/v1/auth/devices'] });
  const everywhere = useCommand('post', '/api/v1/auth/logout-all', {
    onSuccess: () => window.location.assign('/login'),
  });
  const error = endSession.error ?? forget.error ?? everywhere.error;
  return (
    <>
      <PageHead title="Sessions & devices" />
      {error && <p className="error">{errorText(error)}</p>}
      <Card
        title="Signed-in sessions"
        actions={
          <button className="danger" onClick={() => everywhere.mutate({})}>
            Sign out everywhere
          </button>
        }
      >
        <Async q={sessions} empty={(d) => d.length === 0}>
          {(rows) => (
            <>
              <Rows rows={rows} columns={['platform', 'deviceModel', 'createdAt', 'lastUsedAt', 'current']} />
              <div className="stack">
                {rows
                  .filter((s) => !s.current)
                  .map((s) => (
                    <button
                      key={s.id}
                      className="link"
                      onClick={() => endSession.mutate({ params: { id: s.id } })}
                    >
                      End the {s.platform} session last used {new Date(s.lastUsedAt).toLocaleString()}
                    </button>
                  ))}
              </div>
            </>
          )}
        </Async>
      </Card>
      <Card title="Trusted devices">
        <p className="muted">
          A trusted device signs in with the PIN only. Forget a device you no longer use.
        </p>
        <Async q={devices} empty={(d) => d.length === 0}>
          {(rows) => (
            <>
              <Rows rows={rows} columns={['platform', 'model', 'trusted', 'lastSeenAt', 'current']} />
              <div className="stack">
                {rows
                  .filter((d) => !d.current)
                  .map((d) => (
                    <button
                      key={d.id}
                      className="link"
                      onClick={() => forget.mutate({ params: { id: d.id } })}
                    >
                      Forget {d.model ?? d.platform}
                    </button>
                  ))}
              </div>
            </>
          )}
        </Async>
      </Card>
    </>
  );
}
