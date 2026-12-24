'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ApiError } from '@digital-ekub/web-kit/client';
import { formatDay, frequencyText } from '@/components/ekub';
import { Async, EmptyState, Icon, Money, PageHead } from '@/components/ui';
import { useApi } from '@/lib/api';
import { refFrom } from '@/lib/share';

/** Public Ekubs open to join (only when public Ekub is enabled, docs/17 D-03). */
export default function Discover() {
  const q = useApi('/api/v1/discovery/ekubs', { query: { limit: 50 } });
  // A friend's invitation link (?ref=) is passed on to the Ekub the visitor opens.
  const ref = refFrom(useSearchParams().get('ref'));
  const suffix = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  // Switched off is a product state, not a failure: say so, and show the way that works.
  const off = q.error instanceof ApiError && q.error.problem.code === 'PUBLIC_EKUB_DISABLED';
  return (
    <>
      <PageHead title="Discover" sub="Public Ekubs with open places" />
      {off ? (
        <div className="card">
          <EmptyState
            icon="compass"
            title="Public Ekubs are not open yet"
            body="For now you join an Ekub with an invitation code from its organizer. Public groups will be listed here when they open."
            action={
              <Link href="/invitations" className="button primary small">
                <Icon name="key" /> Join with a code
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
            title: 'No public Ekubs with open places',
            body: 'Check back soon, or join one with an invitation code.',
          }}
        >
          {(d) => (
            <div className="ekub-cards">
              {d.data.map((g) => (
                <Link key={g.id} href={`/discover/${g.id}${suffix}`} className="ekub-card">
                  <span className="ekub-card-top">
                    <span className="ekub-card-name">
                      <strong>{g.name}</strong>
                      <span>
                        By {g.organizer.displayName} · starts {formatDay(g.startDate)}
                      </span>
                    </span>
                    <span className="ekub-card-pot">
                      <Money value={g.payoutPerRound} size="lg" />
                      <span>
                        <Money value={g.contribution} /> {frequencyText(g.frequency).toLowerCase()}
                      </span>
                    </span>
                  </span>
                  <span className="places">
                    <strong>{g.availableSlots}</strong> of {g.maxMembers} places left
                  </span>
                  {g.goal && (
                    <span className="goal-chip">
                      <Icon name="star" /> Saving for {g.goal.name} · <Money value={g.goal.amount} /> each
                    </span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </Async>
      )}
    </>
  );
}
