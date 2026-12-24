'use client';

import { Async, Card, EmptyState, Money, PageHead, Stat, Stats } from '@/components/ui';
import { formatDay } from '@/components/ekub';
import { ShareBox } from '@/components/ShareBox';
import { useApi } from '@/lib/api';
import { telegramShare } from '@/lib/share';

/**
 * Inviting friends: the member's referral code, how many people joined through them, and the
 * credit it earned towards an organizer plan.
 */
export default function Referrals() {
  const q = useApi('/api/v1/users/me/referrals');
  return (
    <>
      <PageHead
        title="Invite friends"
        sub="Share a public Ekub, or Digital Ekub itself. When people you brought start saving, you earn credit for your organizer plan."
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
                <Card title="Your link">
                  <p className="hint">
                    Your code is <strong className="num">{r.code}</strong>. Every public Ekub you share from
                    its page carries it too.
                  </p>
                  {link && (
                    <ShareBox
                      link={link}
                      telegram={telegramShare(link, 'Save together with an Ekub on Digital Ekub')}
                      label="Your invitation link as a QR code"
                    />
                  )}
                </Card>
                {r.programme.enabled ? (
                  <Card title="Rewards">
                    <p>
                      For every {r.programme.qualifiedPerReward} people whose Ekub starts, you get{' '}
                      <Money value={r.programme.rewardAmount} /> off your organizer plan.
                    </p>
                    {r.toNextReward !== null && (
                      <p className="hint">
                        {r.toNextReward} more {r.toNextReward === 1 ? 'person' : 'people'} until the next one.
                      </p>
                    )}
                  </Card>
                ) : (
                  <Card title="Rewards">
                    <p className="hint">
                      Rewards are paused at the moment. People you bring are still counted.
                    </p>
                  </Card>
                )}
              </div>
              <div>
                <Stats>
                  <Stat label="Joined through you" value={r.joined} />
                  <Stat label="Ekub started" value={r.qualified} />
                  <Stat label="Credit to use" value={<Money value={r.available} />} />
                </Stats>
                <Card title="Credit earned">
                  {r.credits.length ? (
                    <ul className="cert-list">
                      {r.credits.map((c) => (
                        <li key={c.id}>
                          <div className="cert-row-head">
                            <Money value={c.amount} />
                            <span className="hint">{formatDay(c.createdAt)}</span>
                          </div>
                          <p className="hint">
                            <Money value={c.remaining} /> left
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      title="No credit yet"
                      body="It appears here when people you brought start an Ekub."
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
