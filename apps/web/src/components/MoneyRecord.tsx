'use client';

import Link from 'next/link';
import { formatMoney, sumMoney } from '@digital-ekub/web-kit/format';
import { formatDue } from '@/components/ekub';
import { ProviderLogo } from '@/components/ProviderLogo';
import { Async, Avatar, Card, Icon } from '@/components/ui';
import { providerName } from '@/lib/form-copy';
import { useApi, type Data } from '@/lib/api';
import { useT, type T } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';
import { paymentOfRound } from '@/lib/cadence';

type Record_ = Data<'/api/v1/ekubs/{id}/money-record'>;
type Payment = Record_['payments'][number];
type Pot = Record_['payouts'][number];

const PAY_STATUS: Record<string, { label: string; icon: 'checkCircle' | 'clock' | 'x' | 'refresh' }> = {
  CONFIRMED: { label: msg('Confirmed'), icon: 'checkCircle' },
  PENDING: { label: msg('Being checked'), icon: 'clock' },
  REJECTED: { label: msg('Rejected'), icon: 'x' },
  REVERSED: { label: msg('Reversed'), icon: 'refresh' },
};

const POT_STATUS: Record<string, { label: string; icon: 'checkCircle' | 'clock' | 'x' | 'send' }> = {
  WAITING: { label: msg('Not sent yet'), icon: 'clock' },
  SENT: { label: msg('Sent, waiting for the receiver'), icon: 'send' },
  CONFIRMED: { label: msg('Received'), icon: 'checkCircle' },
  REJECTED: { label: msg('Refused'), icon: 'x' },
  FAILED: { label: msg('Did not go through'), icon: 'x' },
};

const METHOD: Record<string, string> = {
  IN_APP: msg('In the app'),
  CASH: msg('Cash'),
  MOBILE_MONEY_P2P: msg('Mobile money'),
  BANK_TRANSFER: msg('Bank transfer'),
};

/** "Confirmed by Abebe K., the organizer", in the reader's language. */
export function confirmedByText(c: Payment['confirmedBy'], t: T): string | null {
  if (!c) return null;
  switch (c.role) {
    case 'PLATFORM':
      return t('Confirmed by Digital Ekub staff');
    case 'PROVIDER':
      return t('Confirmed by the payment provider');
    case 'OWN_SHARE':
      return t('Own share: nobody else needed to confirm');
    case 'RECIPIENT':
      return t('Confirmed by {name}, who received this round', { name: c.displayName ?? '' });
    default:
      return t('Confirmed by {name}, the organizer', { name: c.displayName ?? '' });
  }
}

const evidenceHref = (id: string) => `/bff/api/v1/contribution-records/${id}/evidence`;

function PaymentRow({ p, cycle }: { p: Payment; cycle?: { frequency: string; k: number } }) {
  const t = useT();
  const s = PAY_STATUS[p.status] ?? PAY_STATUS.PENDING!;
  const by = p.status === 'CONFIRMED' ? confirmedByText(p.confirmedBy, t) : null;
  // The own share already says so in the confirmed line.
  const how = p.providerCode
    ? providerName(p.providerCode)
    : p.method && p.method !== 'OTHER'
      ? t(METHOD[p.method] ?? p.method)
      : null;
  return (
    <li className={`ledger-row is-${p.status.toLowerCase()}`}>
      <Avatar name={p.payer.displayName} />
      <div className="ledger-main">
        <p className="ledger-title">{p.payer.displayName}</p>
        <p className="ledger-meta">
          {cycle && cycle.k > 1 && (
            <span className="ledger-cycle">
              {t(...paymentOfRound(cycle.frequency, p.installmentNumber, cycle.k))}
            </span>
          )}
          <span>{formatDue(p.paidAt)}</span>
          {how && (
            <span className="ledger-how">
              {p.providerCode && <ProviderLogo code={p.providerCode} size="sm" />}
              {how}
            </span>
          )}
          {p.externalReference && <span className="ledger-ref num">{p.externalReference.toUpperCase()}</span>}
          {p.canOpenEvidence && (
            <a href={evidenceHref(p.id)} target="_blank" rel="noopener noreferrer" className="ledger-shot">
              <Icon name="file" size={12} /> {t('Screenshot')}
            </a>
          )}
        </p>
        {by && <p className="ledger-by">{by}</p>}
        {p.status === 'REJECTED' && p.rejectionReason && (
          <p className="ledger-by is-bad">
            {t('Not received:')} {p.rejectionReason}
          </p>
        )}
      </div>
      <div className="ledger-end">
        <strong className="num">{formatMoney(p.amount)}</strong>
        <span className={`ledger-status is-${p.status.toLowerCase()}`}>
          <Icon name={s.icon} size={12} />
          {t(s.label)}
        </span>
      </div>
    </li>
  );
}

/**
 * Every member payment in this Ekub, round by round, newest round first: who paid, how much,
 * when, and who confirmed it. The one who collects the money also sees the transaction ID and
 * the screenshot.
 */
export function MemberPayments({ id, organizer }: { id: string; organizer: boolean }) {
  const t = useT();
  const q = useApi('/api/v1/ekubs/{id}/money-record', { params: { id } });
  return (
    <div className="stack">
      {organizer && (
        <Link href={`/ekubs/${id}/sheet`} className="sheet-entry">
          <span className="sheet-entry-grid" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} className={i % 5 === 3 ? 'is-due' : i > 8 ? 'is-empty' : ''} />
            ))}
          </span>
          <span className="sheet-entry-text">
            <strong>{t('Payment table')}</strong>
            <span>{t('Every member and every round on one sheet. Download it for Excel.')}</span>
          </span>
          <Icon name="chevronRight" />
        </Link>
      )}
      <Async
        q={q}
        empty={(d) => d.payments.length === 0}
        emptyState={{
          icon: 'coins',
          title: t('No payments yet'),
          body: t('They start with the first round.'),
        }}
      >
        {(d) => {
          const rounds = [...new Set(d.payments.map((p) => p.roundNumber))].sort((a, b) => b - a);
          return rounds.map((n) => {
            const rows = d.payments.filter((p) => p.roundNumber === n);
            const confirmed = rows.filter((p) => p.status === 'CONFIRMED');
            return (
              <Card
                key={n}
                title={t('Round {n}', { n })}
                actions={
                  <span className="muted">
                    {t('{amount} confirmed', {
                      amount: formatMoney(
                        sumMoney(confirmed.map((p) => p.amount)) ?? { amount: '0.00', currency: 'ETB' },
                      ),
                    })}
                  </span>
                }
              >
                <ul className="ledger">
                  {rows.map((p) => (
                    <PaymentRow
                      key={p.id}
                      p={p}
                      cycle={{ frequency: d.group.frequency, k: d.group.paymentsPerRound ?? 1 }}
                    />
                  ))}
                </ul>
              </Card>
            );
          });
        }}
      </Async>
    </div>
  );
}

function PotRow({ p }: { p: Pot }) {
  const t = useT();
  const s = POT_STATUS[p.status] ?? POT_STATUS.WAITING!;
  const body = (
    <>
      <span className={`round-no ${p.status === 'CONFIRMED' ? 'done' : ''}`}>{p.roundNumber}</span>
      <div className="ledger-main">
        <p className="ledger-title">{p.receiver ?? t('Receiver not set yet')}</p>
        <p className="ledger-meta">
          <span>
            {p.kind === 'DIRECT'
              ? t('Members paid the receiver directly')
              : p.sentAt
                ? t('Sent {date}', { date: formatDue(p.sentAt) })
                : t('Asked {date}', { date: formatDue(p.requestedAt) })}
          </span>
          {p.providerCode && <span className="ledger-how">{providerName(p.providerCode)}</span>}
          {p.externalReference && <span className="ledger-ref num">{p.externalReference.toUpperCase()}</span>}
          {p.canOpenEvidence && <span className="ledger-shot">{t('Screenshot attached')}</span>}
        </p>
        {p.receiverConfirmedAt && p.kind === 'HANDOVER' && (
          <p className="ledger-by">
            {t('The receiver confirmed on {date}', { date: formatDue(p.receiverConfirmedAt) })}
          </p>
        )}
      </div>
      <div className="ledger-end">
        <strong className="num">{formatMoney(p.amount)}</strong>
        <span
          className={`ledger-status is-${p.status === 'CONFIRMED' ? 'confirmed' : p.status === 'WAITING' || p.status === 'SENT' ? 'pending' : 'rejected'}`}
        >
          <Icon name={s.icon} size={12} />
          {t(s.label)}
        </span>
      </div>
    </>
  );
  return (
    <li className="ledger-row pot">
      {p.kind === 'HANDOVER' ? (
        <Link href={`/payouts/${p.id}`} className="ledger-link">
          {body}
        </Link>
      ) : (
        <div className="ledger-link">{body}</div>
      )}
    </li>
  );
}

/** Every pot handed over in this Ekub, kept apart from the members' payments. */
export function PotPayouts({ id }: { id: string }) {
  const t = useT();
  const q = useApi('/api/v1/ekubs/{id}/money-record', { params: { id } });
  return (
    <Card title={t('Pots handed over')}>
      <Async
        q={q}
        empty={(d) => d.payouts.length === 0}
        emptyState={{
          icon: 'wallet',
          title: t('No payouts yet'),
          body: t('Each round ends with one member receiving the pot.'),
        }}
      >
        {(d) => (
          <ul className="ledger">
            {d.payouts.map((p) => (
              <PotRow key={p.id} p={p} />
            ))}
          </ul>
        )}
      </Async>
    </Card>
  );
}
