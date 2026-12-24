'use client';

import { Async, Card, Icon, PageHead } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';
import { formatDate } from '@digital-ekub/web-kit/format';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

/** Where the account is signed in. Ending sessions asks for the PIN. */
export default function Security() {
  const t = useT();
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
        title={t('Sessions & devices')}
        sub={t('Where your account is signed in. End anything you do not recognise.')}
      />
      {error && (
        <p className="notice bad" role="alert">
          <Icon name="alert" />
          <span>{errorText(error)}</span>
        </p>
      )}
      <Card
        id="sessions"
        title={t('Signed-in sessions')}
        actions={
          <button className="danger small" onClick={() => everywhere.mutate({})}>
            {t('Sign out everywhere')}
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
                      {s.deviceModel ?? t(platformName(s.platform))}
                      {s.current && <span className="badge good">{t('This device')}</span>}
                    </span>
                    <span className="list-meta">
                      {t('Last used {used} · signed in {signed}', {
                        used: formatDate(s.lastUsedAt),
                        signed: formatDate(s.createdAt),
                      })}
                    </span>
                  </div>
                  {!s.current && (
                    <div className="list-end">
                      <button
                        className="small"
                        aria-label={t('End the {platform} session last used {date}', {
                          platform: s.platform ?? '',
                          date: formatDate(s.lastUsedAt),
                        })}
                        onClick={() => endSession.mutate({ params: { id: s.id } })}
                      >
                        {t('End session')}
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
        title={t('Trusted devices')}
        description={t('A trusted device signs in with the PIN only. Forget a device you no longer use.')}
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
                      {d.model ?? t(platformName(d.platform))}
                      {d.current && <span className="badge good">{t('This device')}</span>}
                    </span>
                    <span className="list-meta">
                      {d.trusted ? t('Trusted') : t('Not trusted')}
                      {d.lastSeenAt ? ` · ${t('last seen {date}', { date: formatDate(d.lastSeenAt) })}` : ''}
                    </span>
                  </div>
                  {!d.current && (
                    <div className="list-end">
                      <button
                        className="small ghost"
                        aria-label={t('Forget {name}', { name: d.model ?? d.platform ?? '' })}
                        onClick={() => forget.mutate({ params: { id: d.id } })}
                      >
                        {t('Forget')}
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
  if (!p) return msg('Unknown device');
  return { WEB: msg('Web browser'), ANDROID: msg('Android phone'), IOS: 'iPhone' }[p] ?? p;
}
