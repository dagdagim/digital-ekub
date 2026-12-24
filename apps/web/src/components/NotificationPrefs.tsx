'use client';

import { Icon, Notice } from '@/components/ui';
import { errorText, useCommand } from '@/lib/api';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

type Pref = { category: string; channel: string; enabled: boolean; locked: boolean };

const CATEGORY: Record<string, { name: string; body: string }> = {
  SECURITY: { name: msg('Security'), body: msg('Sign-ins, PIN and phone changes') },
  PAYMENT: { name: msg('Payments'), body: msg('Due dates, receipts and missed payments') },
  ROUND: { name: msg('Rounds'), body: msg('Payouts and whose turn it is') },
  GROUP: { name: msg('Your Ekubs'), body: msg('Invitations, members and announcements') },
  MARKETING: { name: msg('News and offers'), body: msg('Occasional updates from Digital Ekub') },
};
const CHANNEL: Record<string, string> = { PUSH: msg('App'), SMS: 'SMS', IN_APP: msg('Inbox') };
const ORDER = ['SECURITY', 'PAYMENT', 'ROUND', 'GROUP', 'MARKETING'];
/** The channels the API lets a customer switch. */
const SWITCHABLE = ['PUSH', 'SMS'];

/** Who tells you what, and how: one row per kind of message, one switch per channel. */
export function NotificationPrefs({ prefs }: { prefs: Pref[] }) {
  const t = useT();
  const save = useCommand('put', '/api/v1/users/me/notification-preferences', {
    invalidates: ['/api/v1/users/me/notification-preferences'],
  });
  const channels = [...new Set(prefs.map((p) => p.channel))];
  const categories = [...new Set(prefs.map((p) => p.category))].sort(
    (a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99),
  );
  const find = (c: string, ch: string) => prefs.find((p) => p.category === c && p.channel === ch);
  return (
    <>
      <table className="prefs">
        <caption className="prefs-note">
          <Icon name="lock" /> {t('These always reach you: they protect your account and money.')}
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">{t('Messages about')}</span>
            </th>
            {channels.map((ch) => (
              <th key={ch} scope="col">
                {t(CHANNEL[ch] ?? ch)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c}>
              <th scope="row">
                <span className="prefs-name">{t(CATEGORY[c]?.name ?? c)}</span>
                {CATEGORY[c] && <span className="prefs-body">{t(CATEGORY[c].body)}</span>}
              </th>
              {channels.map((ch) => {
                const p = find(c, ch);
                if (!p) return <td key={ch} />;
                const name = t('{what} by {channel}', {
                  what: t(CATEGORY[c]?.name ?? c),
                  channel: t(CHANNEL[ch] ?? ch),
                });
                if (p.locked || !SWITCHABLE.includes(ch))
                  return (
                    <td key={ch}>
                      <Icon name={p.locked ? 'lock' : p.enabled ? 'check' : 'minus'} />
                      <span className="sr-only">
                        {name}: {p.enabled ? t('on') : t('off')}
                        {p.locked && `, ${t('cannot be changed')}`}
                      </span>
                    </td>
                  );
                return (
                  <td key={ch}>
                    <input
                      type="checkbox"
                      role="switch"
                      className="switch"
                      aria-label={name}
                      checked={p.enabled}
                      disabled={save.isPending}
                      onChange={(e) =>
                        save.mutate({
                          body: {
                            items: [
                              {
                                category: c as 'ROUND',
                                channel: ch as 'PUSH',
                                enabled: e.target.checked,
                              },
                            ],
                          },
                        })
                      }
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {save.error && (
        <Notice tone="bad" role="alert">
          {errorText(save.error)}
        </Notice>
      )}
    </>
  );
}
