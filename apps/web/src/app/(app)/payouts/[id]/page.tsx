'use client';

import { useParams } from 'next/navigation';
import { formatDue } from '@/components/ekub';
import { Action, Async, Card, Icon, Money, PageHead, StatusBadge } from '@/components/ui';
import { useApi } from '@/lib/api';
import { PAYOUT_ACTIONS } from '@/lib/operations';

const ATTEMPT: Record<string, string> = {
  QUEUED: 'Waiting to be sent',
  SUBMITTED: 'Sent to the bank or wallet',
  AWAITING_RECIPIENT_CONFIRMATION: 'Waiting for the receiver to confirm',
  CONFIRMED: 'Received',
  FAILED: 'Did not go through',
  REVERSED: 'Returned',
  NEEDS_REVIEW: 'Our team is checking it',
};

/** One pot on its way to the member whose turn it is. */
export default function Payout() {
  const { id } = useParams<{ id: string }>();
  const q = useApi('/api/v1/payouts/{id}', { params: { id } });
  return (
    <div className="narrow-page">
      <Async q={q} lines={6}>
        {(p) => {
          const actions = p.allowedActions.filter((a) => PAYOUT_ACTIONS[a]);
          return (
            <>
              <PageHead
                title={`Pot of round ${p.roundNumber}`}
                back={{ href: `/ekubs/${p.groupId}`, label: 'Ekub' }}
              />
              <section className="sun now-panel" aria-labelledby="payout-title">
                <h2 id="payout-title">
                  For <span className="now-group">{p.recipient.displayName}</span>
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
                        label={PAYOUT_ACTIONS[a]!.label}
                        primary={i === 0}
                      />
                    ))}
                  </div>
                )}
              </section>
              <Card title="Progress">
                <ol className="happened">
                  <li>
                    <span>The payout was prepared</span>
                    <time dateTime={p.createdAt}>{formatDue(p.createdAt)}</time>
                  </li>
                  {p.decidedAt && (
                    <li>
                      <span>It was {p.status === 'REJECTED' ? 'declined' : 'approved'}</span>
                      <time dateTime={p.decidedAt}>{formatDue(p.decidedAt)}</time>
                    </li>
                  )}
                  {p.attempts.map((t) => {
                    const at = t.recipientConfirmedAt ?? t.confirmedAt ?? t.failedAt ?? t.submittedAt;
                    return (
                      <li key={t.id}>
                        <span>
                          {ATTEMPT[t.status] ?? t.status}
                          {t.providerReferenceMasked && (
                            <span className="muted"> · {t.providerReferenceMasked}</span>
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
