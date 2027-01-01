'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ApiError } from '@digital-ekub/web-kit/client';
import { formatDay, perText } from '@/components/ekub';
import { Async, EmptyState, Icon, Money, PageHead } from '@/components/ui';
import { useApi, type Data } from '@/lib/api';
import { potCycle } from '@/lib/cadence';
import { refFrom } from '@/lib/share';
import { useT } from '@/i18n/I18n';
import { TrustBadge } from '@/components/turns';
import { VideoStrip } from '@/components/videos';

/** The videos, then public Ekubs open to join (only when public Ekub is enabled, docs/17 D-03). */
export default function Discover() {
  const t = useT();
  const q = useApi('/api/v1/discovery/ekubs', { query: { limit: 50 } });
  // A friend's invitation link (?ref=) is passed on to the Ekub the visitor opens.
  const ref = refFrom(useSearchParams().get('ref'));
  const suffix = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  // Switched off is a product state, not a failure: say so, and show the way that works.
  const off = q.error instanceof ApiError && q.error.problem.code === 'PUBLIC_EKUB_DISABLED';
  return (
    <>
      <PageHead title={t('Discover')} sub={t('Public Ekubs with open places')} />
      <VideoStrip />
      {off ? (
        <div className="card">
          <EmptyState
            icon="compass"
            title={t('Public Ekubs are not open yet')}
            body={t(
              'For now you join an Ekub with an invitation code from its organizer. Public groups will be listed here when they open.',
            )}
            action={
              <Link href="/invitations" className="button primary small">
                <Icon name="key" /> {t('Join with a code')}
              </Link>
            }
          />
        </div>
      ) : (
        <Async
          q={q}
          empty={(d) => d.data.length === 0}
          emptyState={{
            icon: 'compass',
            title: t('No public Ekubs with open places'),
            body: t('Check back soon, or join one with an invitation code.'),
          }}
        >
          {(d) => (
            <>
              {d.featured.length > 0 && (
                <section aria-labelledby="featured-title" className="featured-strip">
                  <h2 id="featured-title" className="part">
                    {t('Featured')}
                  </h2>
                  <div className="ekub-cards">
                    {d.featured.map((g) => (
                      <EkubCard key={g.id} g={g} suffix={suffix} />
                    ))}
                  </div>
                </section>
              )}
              <div className="ekub-cards">
                {d.data.map((g) => (
                  <EkubCard key={g.id} g={g} suffix={suffix} />
                ))}
              </div>
            </>
          )}
        </Async>
      )}
    </>
  );
}

type Item = Data<'/api/v1/discovery/ekubs'>['data'][number];

function EkubCard({ g, suffix }: { g: Item; suffix: string }) {
  const t = useT();
  return (
    <Link href={`/discover/${g.id}${suffix}`} className="ekub-card">
      <span className="ekub-card-top">
        <span className="ekub-card-name">
          <strong>
            {g.name}
            {g.featured && <span className="badge gold">{t('Featured')}</span>}
          </strong>
          <span>
            {t('By {name} · starts {date}', { name: g.organizer.displayName, date: formatDay(g.startDate) })}
          </span>
          {g.runByDigitalEkub && <span className="badge">{t('Run by Digital Ekub')}</span>}
          <span className="organizer-record">
            <TrustBadge trust={g.organizer.trust} />
          </span>
        </span>
        <span className="ekub-card-pot">
          <Money value={g.payoutPerRound} size="lg" />
          <span>
            <Money value={g.contribution} /> {perText(g.frequency, t)}
          </span>
          {g.paymentsPerRound > 1 && (
            <span className="ekub-card-cycle">{t(...potCycle(g.frequency, g.paymentsPerRound))}</span>
          )}
        </span>
      </span>
      <span className="places">
        <strong>{g.availableSlots}</strong> {t('of {total} places left', { total: g.maxMembers })}
      </span>
      {g.goal && (
        <span className="goal-chip">
          <Icon name="star" /> {t('Saving for: {name}', { name: g.goal.name })} ·{' '}
          <Money value={g.goal.amount} /> {t('each')}
        </span>
      )}
    </Link>
  );
}
