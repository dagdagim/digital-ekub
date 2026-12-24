'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { formatDay, frequencyText, RulesSummary } from '@/components/ekub';
import { Action, Async, Card, Icon, Money, PageHead } from '@/components/ui';
import { useApi } from '@/lib/api';
import { ekubShareLink, refFrom, telegramShare } from '@/lib/share';
import { ShareBox } from '@/components/ShareBox';

/** A public Ekub seen from outside: what it asks, and whether you can join. */
export default function DiscoverItem() {
  const { id } = useParams<{ id: string }>();
  const ekub = useApi('/api/v1/discovery/ekubs/{id}', { params: { id } });
  const eligibility = useApi('/api/v1/discovery/ekubs/{id}/eligibility', { params: { id } });
  // Who shared the link (?ref=), credited when this person's Ekub starts.
  const ref = refFrom(useSearchParams().get('ref'));
  return (
    <Async q={ekub} lines={6}>
      {(g) => (
        <>
          <PageHead
            title={g.name}
            back={{ href: '/discover', label: 'Discover' }}
            meta={
              <>
                <span>Organised by {g.organizer.displayName}</span>
                {g.goal && (
                  <span className="goal-chip">
                    <Icon name="star" /> Saving for {g.goal.name} · <Money value={g.goal.amount} /> each
                  </span>
                )}
              </>
            }
            sub={g.description ?? undefined}
          />
          <section className="sun pot" aria-labelledby="pot-title">
            <div className="pot-top">
              <div className="pot-sum">
                <h2 id="pot-title">The pot each round</h2>
                <Money value={g.payoutPerRound} size="xl" />
              </div>
              <dl className="pot-facts">
                <div>
                  <dt>You pay</dt>
                  <dd>
                    <Money value={g.contribution} /> {frequencyText(g.frequency).toLowerCase()}
                  </dd>
                </div>
                <div>
                  <dt>Places left</dt>
                  <dd>
                    {g.availableSlots} of {g.maxMembers}
                  </dd>
                </div>
                <div>
                  <dt>Starts</dt>
                  <dd>{formatDay(g.startDate)}</dd>
                </div>
              </dl>
            </div>
          </section>
          <div className="split">
            <Card id="agreement" title="The agreement">
              <RulesSummary rules={g.rules} />
            </Card>
            <Card id="can-join" title="Can I join?">
              <Async q={eligibility}>
                {(e) => (
                  <>
                    <ul className="checks">
                      {e.checks.map((c) => (
                        <li key={c.code} className={c.passed ? 'ok' : ''}>
                          <Icon name={c.passed ? 'check' : 'x'} />
                          <span className="sr-only">{c.passed ? 'Yes: ' : 'Not yet: '}</span>
                          {c.message}
                        </li>
                      ))}
                    </ul>
                    {e.eligible && (
                      <Action
                        opKey="POST /api/v1/ekubs/{id}/applications"
                        params={{ id }}
                        label="Ask to join"
                        primary
                        given={{
                          agreementHash: (g.rules.agreement as { hash?: string }).hash,
                          ...(ref ? { ref } : {}),
                        }}
                        copy={{
                          intro: 'By asking you agree to the rules and the agreement shown here.',
                          fields: { message: { label: 'A word to the organizer' }, ref: { hide: true } },
                        }}
                        doneText="Sent. The organizer will answer you."
                      />
                    )}
                  </>
                )}
              </Async>
            </Card>
          </div>
          <ShareEkub id={id} name={g.name} />
        </>
      )}
    </Async>
  );
}

/** Pass a public Ekub on; the link carries the member's referral code. */
function ShareEkub({ id, name }: { id: string; name: string }) {
  const referrals = useApi('/api/v1/users/me/referrals');
  if (typeof window === 'undefined' || referrals.isPending) return null;
  const link = ekubShareLink(window.location.origin, id, referrals.data?.code);
  return (
    <Card
      id="share"
      title="Know someone who would join?"
      description="Send them this Ekub. When their Ekub starts, it counts for your referral rewards."
    >
      <ShareBox
        link={link}
        telegram={telegramShare(link, `Join the Ekub "${name}" on Digital Ekub`)}
        label="This Ekub's link as a QR code"
      />
    </Card>
  );
}
