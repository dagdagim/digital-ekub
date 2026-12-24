'use client';

import { useParams } from 'next/navigation';
import { formatDue } from '@/components/ekub';
import { Action, Async, Card, Icon, Money, PageHead, StatusBadge } from '@/components/ui';
import { useApi } from '@/lib/api';
import { PAYOUT_ACTIONS } from '@/lib/operations';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

const ATTEMPT: Record<string, string> = {
  QUEUED: msg('Waiting to be sent'),
  SUBMITTED: msg('Sent to the bank or wallet'),
  AWAITING_RECIPIENT_CONFIRMATION: msg('Waiting for the receiver to confirm'),
  CONFIRMED: msg('Received'),
  FAILED: msg('Did not go through'),
  REVERSED: msg('Returned'),
  NEEDS_REVIEW: msg('Our team is checking it'),
};

/** One pot on its way to the member whose turn it is. */
export default function Payout() {
  const { id } = useParams<{ id: string }>();
  const t = useT();
  const q = useApi('/api/v1/payouts/{id}', { params: { id } });
  return (
    <div className="narrow-page">
      <Async q={q} lines={6}>
        {(p) => {
          const actions = p.allowedActions.filter((a) => PAYOUT_ACTIONS[a]);
          return (
            <>
              <PageHead
                title={t('Pot of round {n}', { n: p.roundNumber })}
                back={{ href: `/ekubs/${p.groupId}`, label: t('Ekub') }}
              />
              <section className="sun now-panel" aria-labelledby="payout-title">
                <h2 id="payout-title">
                  {t('For')} <span className="now-group">{p.recipient.displayName}</span>
                </h2>
                <Money value={p.amount} size="xl" />
                <p>
                  <StatusBadge value={p.status} />
                </p>
                {actions.length > 0 && (
                  <div className="stack tight fit">
                    {actions.map((a, i) => (
                      <Action
                        key={a}
                        opKey={PAYOUT_ACTIONS[a]!.op}
                        params={{ id }}
                        label={t(PAYOUT_ACTIONS[a]!.label)}
                        primary={i === 0}
                      />
                    ))}
                  </div>
                )}
              </section>
              <Card title={t('Progress')}>
                <ol className="happened">
                  <li>
                    <span>{t('The payout was prepared')}</span>
                    <time dateTime={p.createdAt}>{formatDue(p.createdAt)}</time>
                  </li>
                  {p.decidedAt && (
                    <li>
                      <span>{p.status === 'REJECTED' ? t('It was declined') : t('It was approved')}</span>
                      <time dateTime={p.decidedAt}>{formatDue(p.decidedAt)}</time>
                    </li>
                  )}
                  {p.attempts.map((x) => {
                    const at = x.recipientConfirmedAt ?? x.confirmedAt ?? x.failedAt ?? x.submittedAt;
                    return (
                      <li key={x.id}>
                        <span>
                          {t(ATTEMPT[x.status] ?? x.status)}
                          {x.providerReferenceMasked && (
                            <span className="muted"> · {x.providerReferenceMasked}</span>
                          )}
                        </span>
                        {at && <time dateTime={at}>{formatDue(at)}</time>}
                      </li>
                    );
                  })}
                </ol>
                {p.decisionNote && (
                  <p className="muted">
                    <Icon name="info" /> {p.decisionNote}
                  </p>
                )}
              </Card>
            </>
          );
        }}
      </Async>
    </div>
  );
}
