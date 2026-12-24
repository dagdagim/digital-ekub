'use client';

import { Async, Card, EmptyState, Money, PageHead, Stat, Stats } from '@/components/ui';
import { formatDay } from '@/components/ekub';
import { ShareBox } from '@/components/ShareBox';
import { useApi } from '@/lib/api';
import { telegramShare } from '@/lib/share';
import { useT } from '@/i18n/I18n';

/**
 * Inviting friends: the member's referral code, how many people joined through them, and the
 * credit it earned towards an organizer plan.
 */
export default function Referrals() {
  const t = useT();
  const q = useApi('/api/v1/users/me/referrals');
  return (
    <>
      <PageHead
        title={t('Invite friends')}
        sub={t(
          'Share a public Ekub, or Digital Ekub itself. When people you brought start saving, you earn credit for your organizer plan.',
        )}
      />
      <Async q={q} lines={4}>
        {(r) => {
          const link =
            typeof window === 'undefined'
              ? ''
              : `${window.location.origin}/discover?ref=${encodeURIComponent(r.code)}`;
          return (
            <div className="grid-2">
              <div>
                <Card title={t('Your link')}>
                  <p className="hint">
                    {t('Your code is')} <strong className="num">{r.code}</strong>.{' '}
                    {t('Every public Ekub you share from its page carries it too.')}
                  </p>
                  {link && (
                    <ShareBox
                      link={link}
                      telegram={telegramShare(link, t('Save together with an Ekub on Digital Ekub'))}
                      label={t('Your invitation link as a QR code')}
                    />
                  )}
                </Card>
                {r.programme.enabled ? (
                  <Card title={t('Rewards')}>
                    <p>
                      {t('For every {n} people whose Ekub starts, you get', {
                        n: r.programme.qualifiedPerReward,
                      })}{' '}
                      <Money value={r.programme.rewardAmount} /> {t('off your organizer plan.')}
                    </p>
                    {r.toNextReward !== null && (
                      <p className="hint">
                        {r.toNextReward === 1
                          ? t('1 more person until the next one.')
                          : t('{n} more people until the next one.', { n: r.toNextReward })}
                      </p>
                    )}
                  </Card>
                ) : (
                  <Card title={t('Rewards')}>
                    <p className="hint">
                      {t('Rewards are paused at the moment. People you bring are still counted.')}
                    </p>
                  </Card>
                )}
              </div>
              <div>
                <Stats>
                  <Stat label={t('Joined through you')} value={r.joined} />
                  <Stat label={t('Ekub started')} value={r.qualified} />
                  <Stat label={t('Credit to use')} value={<Money value={r.available} />} />
                </Stats>
                <Card title={t('Credit earned')}>
                  {r.credits.length ? (
                    <ul className="cert-list">
                      {r.credits.map((c) => (
                        <li key={c.id}>
                          <div className="cert-row-head">
                            <Money value={c.amount} />
                            <span className="hint">{formatDay(c.createdAt)}</span>
                          </div>
                          <p className="hint">
                            <Money value={c.remaining} /> {t('left')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      title={t('No credit yet')}
                      body={t('It appears here when people you brought start an Ekub.')}
                    />
                  )}
                </Card>
              </div>
            </div>
          );
        }}
      </Async>
    </>
  );
}
