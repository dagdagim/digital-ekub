'use client';

import { Async, Card, Icon, PageHead } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';
import { formatDate } from '@digital-ekub/web-kit/format';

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
    <div className="narrow-page">
      <PageHead
        title="Sessions & devices"
        sub="Where your account is signed in. End anything you do not recognise."
      />
      {error && (
        <p className="notice bad" role="alert">
          <Icon name="alert" />
          <span>{errorText(error)}</span>
        </p>
      )}
      <Card
        id="sessions"
        title="Signed-in sessions"
        actions={
          <button className="danger small" onClick={() => everywhere.mutate({})}>
            Sign out everywhere
          </button>
        }
      >
        <Async q={sessions} empty={(d) => d.length === 0}>
          {(rows) => (
            <ul className="list">
              {rows.map((s) => (
                <li key={s.id} className="list-row">
                  <span className="lead-icon">
                    <Icon name="device" />
                  </span>
                  <div className="list-main">
                    <span className="list-title">
                      {s.deviceModel ?? platformName(s.platform)}
                      {s.current && <span className="badge good">This device</span>}
                    </span>
                    <span className="list-meta">
                      Last used {formatDate(s.lastUsedAt)} · signed in {formatDate(s.createdAt)}
                    </span>
                  </div>
                  {!s.current && (
                    <div className="list-end">
                      <button
                        className="small"
                        aria-label={`End the ${s.platform} session last used ${new Date(s.lastUsedAt).toLocaleString()}`}
                        onClick={() => endSession.mutate({ params: { id: s.id } })}
                      >
                        End session
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Async>
      </Card>
      <Card
        id="devices"
        title="Trusted devices"
        description="A trusted device signs in with the PIN only. Forget a device you no longer use."
      >
        <Async q={devices} empty={(d) => d.length === 0}>
          {(rows) => (
            <ul className="list">
              {rows.map((d) => (
                <li key={d.id} className="list-row">
                  <span className="lead-icon">
                    <Icon name={d.trusted ? 'shield' : 'device'} />
                  </span>
                  <div className="list-main">
                    <span className="list-title">
                      {d.model ?? platformName(d.platform)}
                      {d.current && <span className="badge good">This device</span>}
                    </span>
                    <span className="list-meta">
                      {d.trusted ? 'Trusted' : 'Not trusted'}
                      {d.lastSeenAt ? ` · last seen ${formatDate(d.lastSeenAt)}` : ''}
                    </span>
                  </div>
                  {!d.current && (
                    <div className="list-end">
                      <button
                        className="small ghost"
                        aria-label={`Forget ${d.model ?? d.platform}`}
                        onClick={() => forget.mutate({ params: { id: d.id } })}
                      >
                        Forget
                      </button>
                    </div>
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

function platformName(p: string | null): string {
  if (!p) return 'Unknown device';
  return { WEB: 'Web browser', ANDROID: 'Android phone', IOS: 'iPhone' }[p] ?? p;
}
