'use client';

import Link from 'next/link';
import { sumMoney } from '@digital-ekub/web-kit/format';
import { EkubRow, ObligationRow, formatDue } from '@/components/ekub';
import { SetupSteps, Welcome, type SetupStep } from '@/components/home';
import { Action, Async, Card, EmptyState, Icon, Money, PageHead, Stat, Stats } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';

const TODAY = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Africa/Addis_Ababa',
});

/** What needs the customer's attention: payments due, payments to confirm, their Ekubs. */
export default function Home() {
  const me = useMe();
  const due = useApi('/api/v1/contributions', { query: { status: 'DUE', limit: 20 } });
  const overdue = useApi('/api/v1/contributions', { query: { status: 'OVERDUE', limit: 20 } });
  const attest = useApi('/api/v1/contribution-records/pending-attestation');
  const ekubs = useApi('/api/v1/ekubs', { query: { limit: 20 } });

  const owed = [...(overdue.data?.data ?? []), ...(due.data?.data ?? [])];
  const owedTotal = sumMoney(owed.map((o) => o.totalDue));
  const overdueTotal = sumMoney((overdue.data?.data ?? []).map((o) => o.totalDue));
  const loaded = due.isSuccess && overdue.isSuccess;
  const active = (ekubs.data?.data ?? []).filter(
    (g) => !['CANCELLED', 'CLOSED', 'COMPLETED', 'TERMINATED'].includes(g.status),
  );
  const nextDue = owed.slice().sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
  const payoutAccounts = useApi('/api/v1/users/me/payout-accounts');

  // Someone in no Ekub yet gets a welcome and the steps to get there, not a wall of zeros.
  const isNew = ekubs.isSuccess && ekubs.data.data.length === 0;
  const steps: SetupStep[] = [
    {
      done: me.kycLevel !== 'L0_PHONE',
      title: 'Verify your identity',
      body: 'Add your name and a photo of your Fayda national ID. Organizers see who is joining.',
      href: '/profile',
      cta: 'Verify',
    },
    {
      done: payoutAccounts.isSuccess && payoutAccounts.data.length > 0,
      title: 'Add a payout account',
      body: 'The mobile money or bank account your pot is paid into when it is your turn.',
      href: '/payout-accounts',
      cta: 'Add account',
    },
    {
      done: ekubs.isSuccess && ekubs.data.data.length > 0,
      title: 'Join or start an Ekub',
      body: 'With an invitation code from an organizer, or from the public list.',
      href: '/invitations',
      cta: 'Join',
    },
  ];
  const setupLeft = payoutAccounts.isSuccess && steps.some((s) => !s.done);

  const sub = !loaded
    ? 'Your Ekub at a glance'
    : isNew
      ? 'Welcome to Digital Ekub.'
      : owed.length > 0
        ? `${owed.length} ${owed.length === 1 ? 'payment' : 'payments'} due · next ${formatDue(nextDue!.dueAt)}`
        : 'You are all paid up.';

  return (
    <>
      <PageHead
        eyebrow={TODAY.format(new Date())}
        title={`Selam${me.profile?.displayName ? `, ${me.profile.displayName}` : ''}`}
        sub={sub}
        actions={
          isNew ? undefined : me.capabilities.canOrganize ? (
            <Link href="/ekubs/new" className="button">
              <Icon name="plus" /> Create an Ekub
            </Link>
          ) : (
            <Link href="/invitations" className="button">
              <Icon name="key" /> Join with a code
            </Link>
          )
        }
      />

      {isNew ? (
        <>
          <Welcome canOrganize={me.capabilities.canOrganize} />
          {setupLeft && <SetupSteps steps={steps} />}
        </>
      ) : (
        <>
          <Stats label="Summary">
            <Stat
              label="To pay now"
              icon="coins"
              value={loaded ? <Money value={owedTotal ?? { amount: '0.00', currency: 'ETB' }} /> : '…'}
              note={
                nextDue ? `Next deadline ${formatDue(nextDue.dueAt)}` : loaded ? 'Nothing due' : undefined
              }
              tone={owed.length > 0 ? 'accent' : undefined}
            />
            <Stat
              label="Overdue"
              icon="alert"
              value={
                overdue.isSuccess ? (
                  <Money value={overdueTotal ?? { amount: '0.00', currency: 'ETB' }} />
                ) : (
                  '…'
                )
              }
              note={
                overdue.data?.data.length ? `${overdue.data.data.length} payment(s) late` : 'You are on time'
              }
              tone={overdue.data?.data.length ? 'bad' : undefined}
            />
            <Stat
              label="To confirm"
              icon="checkCircle"
              value={attest.isSuccess ? attest.data.length : '…'}
              note="Payments others recorded"
              tone={attest.data?.length ? 'warn' : undefined}
            />
            <Stat
              label="My Ekubs"
              icon="circle"
              value={ekubs.isSuccess ? active.length : '…'}
              href="/ekubs"
            />
          </Stats>

          <div className="grid-2">
            <Card title="Needs paying" actions={<Link href="/contributions">All contributions</Link>}>
              {overdue.isError || due.isError ? (
                <Async q={overdue.isError ? overdue : due}>{() => null}</Async>
              ) : !loaded ? (
                <Async q={due}>{() => null}</Async>
              ) : owed.length === 0 ? (
                <EmptyState
                  compact
                  tone="good"
                  icon="check"
                  title="You are all paid up"
                  body="New payments appear here when a round opens."
                />
              ) : (
                <ul className="list attention-list">
                  {owed.map((o) => (
                    <li key={o.id}>
                      <ObligationRow o={o} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Payments to confirm">
              <Async
                q={attest}
                empty={(d) => d.length === 0}
                emptyState={{
                  icon: 'checkCircle',
                  title: 'Nothing to confirm',
                  body: 'When a member records a cash or transfer payment to you, you confirm it here.',
                }}
              >
                {(rows) => (
                  <div>
                    {rows.map((r) => (
                      <div key={r.id} className="confirm-item">
                        <div className="spread">
                          <div className="list-main">
                            <span className="list-title">{r.payer} paid you</span>
                            <span className="list-meta">
                              <span>{r.group.name}</span>
                              <span>Round {r.roundNumber}</span>
                            </span>
                          </div>
                          <Money value={r.amount} size="lg" />
                        </div>
                        <div className="confirm-facts">
                          <span>
                            <b>Paid</b>
                            {formatDue(r.paidAt)}
                          </span>
                          {r.method && (
                            <span>
                              <b>Method</b>
                              {r.method.replace(/_/g, ' ').toLowerCase()}
                            </span>
                          )}
                          {r.externalReference && (
                            <span>
                              <b>Reference</b>
                              <span className="mono">{r.externalReference}</span>
                            </span>
                          )}
                        </div>
                        <p className="hint">Confirm only if the money reached you.</p>
                        <Action
                          opKey="POST /api/v1/contribution-records/{id}/attest"
                          params={{ id: r.id }}
                          label={`Confirm or dispute (as ${r.attestAs.toLowerCase()})`}
                          primary
                        />
                      </div>
                    ))}
                  </div>
                )}
              </Async>
            </Card>
          </div>

          <Card title="My Ekubs" actions={<Link href="/ekubs">See all</Link>}>
            <Async
              q={ekubs}
              empty={(d) => d.data.length === 0}
              emptyState={{
                icon: 'circle',
                title: 'You are not in an Ekub yet',
                body: 'Ask an organizer for an invitation code, or find a public Ekub to join.',
                action: (
                  <div className="row">
                    <Link href="/invitations" className="button primary small">
                      Join with a code
                    </Link>
                    <Link href="/discover" className="button small">
                      Discover
                    </Link>
                  </div>
                ),
              }}
            >
              {(d) => (
                <ul className="list">
                  {d.data.slice(0, 6).map((g) => (
                    <li key={g.id}>
                      <EkubRow g={g} />
                    </li>
                  ))}
                </ul>
              )}
            </Async>
          </Card>

          {setupLeft && <SetupSteps steps={steps} title="Finish setting up" />}
        </>
      )}
    </>
  );
}
