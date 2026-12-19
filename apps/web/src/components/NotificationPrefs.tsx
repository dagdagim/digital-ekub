import { Icon } from '@/components/ui';

type Pref = { category: string; channel: string; enabled: boolean; locked: boolean };

const CATEGORY: Record<string, { name: string; body: string }> = {
  SECURITY: { name: 'Security', body: 'Sign-ins, PIN and phone changes' },
  PAYMENT: { name: 'Payments', body: 'Due dates, receipts and missed payments' },
  ROUND: { name: 'Rounds', body: 'Draws, payouts and whose turn it is' },
  GROUP: { name: 'Your Ekubs', body: 'Invitations, members and announcements' },
  MARKETING: { name: 'News and offers', body: 'Occasional updates from Digital Ekub' },
};
const CHANNEL: Record<string, string> = { PUSH: 'App', SMS: 'SMS', IN_APP: 'Inbox' };
const ORDER = ['SECURITY', 'PAYMENT', 'ROUND', 'GROUP', 'MARKETING'];

/** Who tells you what, and how: one row per kind of message, one column per channel. */
export function NotificationPrefs({ prefs }: { prefs: Pref[] }) {
  const channels = [...new Set(prefs.map((p) => p.channel))];
  const categories = [...new Set(prefs.map((p) => p.category))].sort(
    (a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99),
  );
  const find = (c: string, ch: string) => prefs.find((p) => p.category === c && p.channel === ch);
  return (
    <table className="prefs">
      <caption className="prefs-note">
        <Icon name="lock" /> Locked messages always reach you: they protect your account and money.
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
              return (
                <td key={ch}>
                  <span className={`pref ${p.enabled ? 'on' : 'off'}`}>
                    <Icon name={p.locked ? 'lock' : p.enabled ? 'check' : 'minus'} />
                    <span className="pref-word">{p.enabled ? 'On' : 'Off'}</span>
                    {p.locked && <span className="sr-only"> (always on for your safety)</span>}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
