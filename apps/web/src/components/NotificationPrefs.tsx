'use client';

import { Icon, Notice } from '@/components/ui';
import { errorText, useCommand } from '@/lib/api';

type Pref = { category: string; channel: string; enabled: boolean; locked: boolean };

const CATEGORY: Record<string, { name: string; body: string }> = {
  SECURITY: { name: 'Security', body: 'Sign-ins, PIN and phone changes' },
  PAYMENT: { name: 'Payments', body: 'Due dates, receipts and missed payments' },
  ROUND: { name: 'Rounds', body: 'Payouts and whose turn it is' },
  GROUP: { name: 'Your Ekubs', body: 'Invitations, members and announcements' },
  MARKETING: { name: 'News and offers', body: 'Occasional updates from Digital Ekub' },
};
const CHANNEL: Record<string, string> = { PUSH: 'App', SMS: 'SMS', IN_APP: 'Inbox' };
const ORDER = ['SECURITY', 'PAYMENT', 'ROUND', 'GROUP', 'MARKETING'];
/** The channels the API lets a customer switch. */
const SWITCHABLE = ['PUSH', 'SMS'];

/** Who tells you what, and how: one row per kind of message, one switch per channel. */
export function NotificationPrefs({ prefs }: { prefs: Pref[] }) {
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
          <Icon name="lock" /> These always reach you: they protect your account and money.
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Messages about</span>
            </th>
            {channels.map((ch) => (
              <th key={ch} scope="col">
                {CHANNEL[ch] ?? ch}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c}>
              <th scope="row">
                <span className="prefs-name">{CATEGORY[c]?.name ?? c}</span>
                {CATEGORY[c] && <span className="prefs-body">{CATEGORY[c].body}</span>}
              </th>
              {channels.map((ch) => {
                const p = find(c, ch);
                if (!p) return <td key={ch} />;
                const name = `${CATEGORY[c]?.name ?? c} by ${CHANNEL[ch] ?? ch}`;
                if (p.locked || !SWITCHABLE.includes(ch))
                  return (
                    <td key={ch}>
                      <Icon name={p.locked ? 'lock' : p.enabled ? 'check' : 'minus'} />
                      <span className="sr-only">
                        {name}: {p.enabled ? 'on' : 'off'}
                        {p.locked && ', cannot be changed'}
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
