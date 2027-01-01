'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { formatDay, perText, RulesSummary } from '@/components/ekub';
import { Action, Async, Card, Icon, Money, PageHead } from '@/components/ui';
import { useApi } from '@/lib/api';
import { potCycle } from '@/lib/cadence';
import { ekubShareLink, refFrom, telegramShare } from '@/lib/share';
import { ShareBox } from '@/components/ShareBox';
import { useT } from '@/i18n/I18n';
import { TrustBadge } from '@/components/turns';

/** A public Ekub seen from outside: what it asks, and whether you can join. */
export default function DiscoverItem() {
  const { id } = useParams<{ id: string }>();
  const t = useT();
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
            back={{ href: '/discover', label: t('Discover') }}
            meta={
              <>
                <span>
                  {g.runByDigitalEkub
                    ? t('Run by Digital Ekub. Members pay Digital Ekub’s account.')
                    : t('Organised by {name}', { name: g.organizer.displayName })}
                </span>
                <span className="organizer-record">
                  {t("Organizer's payment record")} <TrustBadge trust={g.organizer.trust} />
                </span>
                {g.goal && (
                  <span className="goal-chip">
                    <Icon name="star" /> {t('Saving for: {name}', { name: g.goal.name })} ·{' '}
                    <Money value={g.goal.amount} /> {t('each')}
                  </span>
                )}
              </>
            }
            sub={g.description ?? undefined}
          />
          <section className="sun pot" aria-labelledby="pot-title">
            <div className="pot-top">
              <div className="pot-sum">
                <h2 id="pot-title">{t('The pot each round')}</h2>
                <Money value={g.payoutPerRound} size="xl" />
                {g.paymentsPerRound > 1 && (
                  <p className="outlook-cycle">{t(...potCycle(g.frequency, g.paymentsPerRound))}</p>
                )}
              </div>
              <dl className="pot-facts">
                <div>
                  <dt>{t('You pay')}</dt>
                  <dd>
                    <Money value={g.contribution} /> {perText(g.frequency, t)}
                  </dd>
                </div>
                <div>
                  <dt>{t('Places left')}</dt>
                  <dd>{t('{n} of {total}', { n: g.availableSlots, total: g.maxMembers })}</dd>
                </div>
                <div>
                  <dt>{t('Starts')}</dt>
                  <dd>{formatDay(g.startDate)}</dd>
                </div>
              </dl>
            </div>
          </section>
          <div className="split">
            <Card id="agreement" title={t('The agreement')}>
              <RulesSummary rules={g.rules} />
            </Card>
            <Card id="can-join" title={t('Can I join?')}>
              <Async q={eligibility}>
                {(e) => (
                  <>
                    <ul className="checks">
                      {e.checks.map((c) => (
                        <li key={c.code} className={c.passed ? 'ok' : ''}>
                          <Icon name={c.passed ? 'check' : 'x'} />
                          <span className="sr-only">{c.passed ? t('Yes:') : t('Not yet:')} </span>
                          {c.message}
                        </li>
                      ))}
                    </ul>
                    {e.eligible && (
                      <Action
                        opKey="POST /api/v1/ekubs/{id}/applications"
                        params={{ id }}
                        label={t('Ask to join')}
                        primary
                        given={{
                          agreementHash: (g.rules.agreement as { hash?: string }).hash,
                          ...(ref ? { ref } : {}),
                        }}
                        copy={{
                          intro: t('By asking you agree to the rules and the agreement shown here.'),
                          fields: { message: { label: t('A word to the organizer') }, ref: { hide: true } },
                        }}
                        doneText={t('Sent. The organizer will answer you.')}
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
  const t = useT();
  const referrals = useApi('/api/v1/users/me/referrals');
  if (typeof window === 'undefined' || referrals.isPending) return null;
  const link = ekubShareLink(window.location.origin, id, referrals.data?.code);
  return (
    <Card
      id="share"
      title={t('Know someone who would join?')}
      description={t('Send them this Ekub. When their Ekub starts, it counts for your referral rewards.')}
    >
      <ShareBox
        link={link}
        telegram={telegramShare(link, t('Join the Ekub "{name}" on Digital Ekub', { name }))}
        label={t("This Ekub's link as a QR code")}
      />
    </Card>
  );
}
