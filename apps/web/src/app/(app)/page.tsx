'use client';

import Link from 'next/link';
import { sumMoney } from '@digital-ekub/web-kit/format';
import { EkubCard, ekubLine, formatDue, isAhead, ObligationRow } from '@/components/ekub';
import { SetupSteps, Welcome, type SetupStep } from '@/components/home';
import { Action, Async, Icon, Loading, Money, PageHead } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi, type Data } from '@/lib/api';

type Obligation = Data<'/api/v1/contributions'>['data'][number];
type Ekub = Data<'/api/v1/ekubs'>['data'][number];

const ENDED = ['CANCELLED', 'CLOSED', 'COMPLETED', 'TERMINATED'];
/** Which Ekub matters most when nothing is due. */
const ORDER = ['ACTIVE', 'READY', 'RECRUITING', 'PENDING_REVIEW', 'DRAFT'];

/** One answer to "do I have to do anything?", then your Ekubs. */
export default function Home() {
  const me = useMe();
  const due = useApi('/api/v1/contributions', { query: { status: 'DUE', limit: 20 } });
  const overdue = useApi('/api/v1/contributions', { query: { status: 'OVERDUE', limit: 20 } });
  const ekubs = useApi('/api/v1/ekubs', { query: { limit: 20 } });
  const payoutAccounts = useApi('/api/v1/users/me/payout-accounts');

  const owed = [...(overdue.data?.data ?? []), ...(due.data?.data ?? [])].sort((a, b) =>
    a.dueAt.localeCompare(b.dueAt),
  );
  const active = (ekubs.data?.data ?? [])
    .filter((g) => !ENDED.includes(g.status))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

  // Someone in no Ekub yet gets a welcome and the steps to get there, not a wall of zeros.
  const isNew = ekubs.isSuccess && ekubs.data.data.length === 0;
  const steps: SetupStep[] = [
    {
      done: me.kycLevel !== 'L0_PHONE',
      title: 'Verify your identity',
      body: 'Your name and a photo of your Fayda national ID, so members know who is joining.',
      href: '/profile',
      cta: 'Verify',
    },
    {
      done: payoutAccounts.isSuccess && payoutAccounts.data.length > 0,
      title: 'Add a payout account',
      body: 'The mobile money or bank account your pot goes to when it is your turn.',
      href: '/payout-accounts',
      cta: 'Add account',
    },
  ];
  const setupLeft = payoutAccounts.isSuccess && steps.some((s) => !s.done);
  const name = me.profile?.givenName || me.profile?.displayName;

  return (
    <>
      <PageHead
        title={`Selam${name ? `, ${name}` : ''}`}
        actions={
          !isNew && me.capabilities.canOrganize ? (
            <Link href="/ekubs/new" className="button">
              <Icon name="plus" /> Create an Ekub
            </Link>
          ) : undefined
        }
      />

      {isNew ? (
        <Welcome canOrganize={me.capabilities.canOrganize} />
      ) : due.isError || overdue.isError ? (
        <Async q={due.isError ? due : overdue}>{() => null}</Async>
      ) : !due.isSuccess || !overdue.isSuccess || ekubs.isPending ? (
        <div className="sun now-panel">
          <Loading lines={3} />
        </div>
      ) : owed.length > 0 ? (
        <ToPay owed={owed} />
      ) : (
        <PaidUp next={active[0]} />
      )}

      <ToConfirm />

      {!isNew && (
        <section className="home-ekubs" aria-labelledby="home-ekubs">
          <div className="section-head">
            <h2 id="home-ekubs">My Ekubs</h2>
            {(ekubs.data?.data.length ?? 0) > 4 && <Link href="/ekubs">See all</Link>}
          </div>
          <Async q={ekubs} lines={4}>
            {(d) => (
              <div className="ekub-cards">
                {(active.length > 0 ? active : d.data).slice(0, 4).map((g) => (
                  <EkubCard key={g.id} g={g} />
                ))}
              </div>
            )}
          </Async>
        </section>
      )}

      {setupLeft && <SetupSteps steps={steps} title="Before your first pot" />}
    </>
  );
}

/** The next payment, as large as it matters; the others under it. */
function ToPay({ owed }: { owed: Obligation[] }) {
  const [first, ...rest] = owed as [Obligation, ...Obligation[]];
  const late = first.status === 'OVERDUE' || first.isLate;
  const total = sumMoney(owed.map((o) => o.totalDue));
  return (
    <>
      <section className="sun now-panel" aria-labelledby="now-title">
        <h2 id="now-title">
          {late ? 'You are late with' : 'You pay next'} <span className="now-group">{first.group.name}</span>
        </h2>
        <Money value={first.totalDue} size="xl" />
        <div className="now-foot">
          <p>
            Round {first.roundNumber} · {late ? 'was due' : 'due'} {formatDue(first.dueAt)}
          </p>
          <Link href={`/contributions/${first.id}`} className="button primary">
            Pay this round
          </Link>
        </div>
      </section>
      {rest.length > 0 && (
        <section className="panel" aria-label="Other payments due">
          <div className="panel-head">
            <h2>Also due</h2>
            {total && (
              <span className="muted">
                <Money value={total} /> in all
              </span>
            )}
          </div>
          <div className="panel-body">
            <ul className="list">
              {rest.map((o) => (
                <li key={o.id}>
                  <ObligationRow o={o} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}

/** Nothing to pay: say so, and what comes next in the Ekub that matters most. */
function PaidUp({ next }: { next?: Ekub }) {
  const mine = next?.myMembership?.position;
  return (
    <section className="sun now-panel calm" aria-labelledby="now-title">
      <h2 id="now-title" className="now-big">
        {next?.status === 'ACTIVE' && !isAhead(next) ? 'You are all paid up' : 'Nothing to pay yet'}
      </h2>
      {next && (
        <div className="now-foot">
          <p>
            <strong>{next.name}:</strong> {lower(ekubLine(next, null))}
            {mine ? `. Your turn for the pot is round ${mine}.` : '.'}
          </p>
          <Link href={`/ekubs/${next.id}`} className="button primary">
            Open
          </Link>
        </div>
      )}
    </section>
  );
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Cash and transfers other members say they paid you. Hidden while there are none. */
function ToConfirm() {
  const q = useApi('/api/v1/contribution-records/pending-attestation');
  if (q.isPending || (q.isSuccess && q.data.length === 0)) return null;
  return (
    <section className="panel" aria-labelledby="confirm-title">
      <div className="panel-head">
        <h2 id="confirm-title">Did this money reach you?</h2>
      </div>
      <div className="panel-body flush-sides">
        <Async q={q}>
          {(rows) => (
            <>
              {rows.map((r) => (
                <div key={r.id} className="confirm-item">
                  <div className="spread">
                    <div className="list-main">
                      <span className="list-title">{r.payer} says they paid you</span>
                      <span className="list-meta">
                        <span>{r.group.name}</span>
                        <span>Round {r.roundNumber}</span>
                        <span>{formatDue(r.paidAt)}</span>
                        {r.method && <span>{r.method.replace(/_/g, ' ').toLowerCase()}</span>}
                        {r.externalReference && <span className="mono">{r.externalReference}</span>}
                      </span>
                    </div>
                    <Money value={r.amount} size="lg" />
                  </div>
                  <Action
                    opKey="POST /api/v1/contribution-records/{id}/attest"
                    params={{ id: r.id }}
                    label="Confirm or dispute"
                    primary
                  />
                </div>
              ))}
            </>
          )}
        </Async>
      </div>
    </section>
  );
}
