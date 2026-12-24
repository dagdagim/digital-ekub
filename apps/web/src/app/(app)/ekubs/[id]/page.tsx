'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { EVIDENCE, formatDue, frequencyText, formatDay, RulesSummary } from '@/components/ekub';
import {
  Action,
  Async,
  Avatar,
  Card,
  Icon,
  Money,
  PageHead,
  StatusBadge,
  TabPanel,
  Tabs,
} from '@/components/ui';
import { humanizeCode } from '@digital-ekub/web-kit/format';
import { ACTION_ORDER, FORWARD, GroupAction } from '@/components/group-actions';
import { FeaturedCard } from '@/components/FeaturedCard';
import { GoalCard } from '@/components/GoalCard';
import { SignedCopies } from '@/components/SignAgreement';
import { RoundTrack } from '@/components/track';
import { DrawCard, SwapsCard, TrustBadge } from '@/components/turns';
import { stateLine } from '@/lib/turns';
import { useApi, type Data } from '@/lib/api';

const TABS = ['Rounds', 'Members', 'Payments', 'Payouts', 'Announcements', 'Rules'] as const;
type Tab = (typeof TABS)[number];

/** One Ekub: progress, its rounds, members and money, and the actions the API offers. */
export default function EkubPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>('Rounds');
  const group = useApi('/api/v1/ekubs/{id}', { params: { id } });

  return (
    <Async q={group} lines={6}>
      {(g) => {
        const actions = ACTION_ORDER.filter((a) => g.allowedActions.includes(a));
        const member = g.access === 'MEMBER';
        const visible = TABS.filter((t) => {
          if (t === 'Rounds') return g.allowedActions.includes('VIEW_ROUNDS');
          if (t === 'Members' || t === 'Announcements')
            return g.allowedActions.includes(`VIEW_${t.toUpperCase()}`);
          return member || t === 'Rules';
        });
        const active = visible.includes(tab) ? tab : (visible[0] ?? 'Rules');
        const myPosition = g.myMembership?.position ?? null;
        return (
          <>
            <PageHead
              title={g.name}
              back={{ href: '/ekubs', label: 'My Ekubs' }}
              meta={
                <>
                  <StatusBadge value={g.status} />
                  <span>
                    Organised by {g.organizer.displayName}
                    {g.organizer.verified && (
                      <span className="verified">
                        {' '}
                        <Icon name="shield" /> verified
                      </span>
                    )}
                  </span>
                  <span className="ref">{g.referenceCode}</span>
                </>
              }
              sub={g.description ?? undefined}
            />

            <Pot g={g} members={g.allowedActions.includes('VIEW_MEMBERS')} />
            {member && <GoalCard g={g} />}
            {g.myMembership?.role === 'ORGANIZER' && g.visibility === 'PUBLIC' && <FeaturedCard g={g} />}

            <div className="ekub-layout">
              {actions.length > 0 && (
                <aside className="ekub-actions" aria-label="Actions">
                  <Card title="What you can do">
                    <div className="stack tight">
                      {actions.map((a, i) => (
                        <GroupAction key={a} g={g} action={a} primary={i === 0 && FORWARD.includes(a)} />
                      ))}
                    </div>
                  </Card>
                  {g.allowedActions.includes('REVIEW_APPLICATIONS') && <Applications id={id} />}
                </aside>
              )}
              <div className="ekub-main">
                <Tabs
                  label="Ekub sections"
                  idBase="ekub"
                  items={visible.map((t) => ({ key: t, label: t }))}
                  value={active}
                  onChange={setTab}
                />
                <TabPanel idBase="ekub" tab={active}>
                  {active === 'Rounds' && (
                    <div className="stack">
                      {g.rules.payoutAllocationMethod === 'RANDOM_DRAW' && <DrawCard g={g} />}
                      <Rounds id={id} />
                    </div>
                  )}
                  {active === 'Members' && (
                    <div className="stack">
                      {member && <SwapsCard g={g} />}
                      <Members
                        id={id}
                        myPosition={myPosition}
                        canRemove={g.allowedActions.includes('REMOVE_MEMBER')}
                        canChangeRoles={g.allowedActions.includes('CHANGE_ROLES')}
                      />
                    </div>
                  )}
                  {active === 'Payments' && <Payments id={id} />}
                  {active === 'Payouts' && <Payouts id={id} />}
                  {active === 'Announcements' && <Announcements id={id} />}
                  {active === 'Rules' && (
                    <div className="stack">
                      <Card>
                        <RulesSummary rules={g.rules} payoutPerRound={g.payoutPerRound} />
                      </Card>
                      {member && <SignedCopies id={id} />}
                    </div>
                  )}
                </TabPanel>
              </div>
            </div>
          </>
        );
      }}
    </Async>
  );
}

/** The pot, what it takes to fill it, and everyone in line for it. */
function Pot({ g, members }: { g: Data<'/api/v1/ekubs/{id}'>; members: boolean }) {
  const q = useApi('/api/v1/ekubs/{id}/members', { params: { id: g.id } }, { enabled: members });
  const people = new Map<number, string>();
  for (const m of q.data ?? []) if (m.position !== null) people.set(m.position, m.displayName);
  const rounds = g.rules.numberOfRounds;
  const current = g.progress?.currentRound ?? null;
  const mine = g.myMembership?.position ?? null;
  const left = g.rules.maxMembers - g.memberCount;
  return (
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
              <Money value={g.rules.contribution} /> {frequencyText(g.rules.frequency).toLowerCase()}
            </dd>
          </div>
          <div>
            <dt>Members</dt>
            <dd>{left > 0 ? `${g.memberCount} of ${g.rules.maxMembers}` : `${g.memberCount}, full`}</dd>
          </div>
          <div>
            <dt>{current ? 'Now' : 'Starts'}</dt>
            <dd>{current ? `Round ${current} of ${rounds}` : formatDay(g.rules.startDate)}</dd>
          </div>
          {mine !== null && (
            <div>
              <dt>Your turn</dt>
              <dd>Round {mine}</dd>
            </div>
          )}
        </dl>
      </div>
      <RoundTrack
        total={rounds}
        current={current}
        done={g.progress?.roundsCompleted ?? 0}
        mine={mine}
        people={people.size > 0 ? people : undefined}
      />
    </section>
  );
}

const OVER = ['COMPLETED', 'CANCELLED'];

function Rounds({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/rounds', { params: { id } });
  return (
    <Card>
      <Async
        q={q}
        empty={(d) => d.length === 0}
        emptyState={{
          icon: 'calendar',
          title: 'No rounds yet',
          body: 'Rounds are scheduled when the Ekub starts, one for each member.',
        }}
      >
        {(rows) => (
          <ul className="list">
            {rows.map((r) => {
              const over = OVER.includes(r.status);
              const waiting = r.status === 'SCHEDULED';
              return (
                <li key={r.id} className="list-row numbered">
                  <span className={`round-no ${over ? 'done' : waiting ? '' : 'now'}`}>{r.roundNumber}</span>
                  <span className="list-main">
                    <span className="list-title">
                      {r.recipient ? `${r.recipient.displayName} receives` : 'Receiver not set yet'}
                    </span>
                    <span className="list-meta">
                      <span>Pay by {formatDue(r.contributionDeadline)}</span>
                      <span>Pot handed over {formatDue(r.scheduledPayoutAt)}</span>
                    </span>
                  </span>
                  <span className="row-end">
                    {!waiting && (
                      <>
                        <Money value={r.collected} />
                        <small className={r.states.late > 0 ? 'late' : undefined}>
                          {r.outstandingCount > 0 || r.states.checking > 0
                            ? stateLine(r.states)
                            : over
                              ? 'Finished'
                              : 'Everyone has paid'}
                        </small>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Async>
    </Card>
  );
}

function Members({
  id,
  myPosition,
  canRemove,
  canChangeRoles,
}: {
  id: string;
  myPosition: number | null;
  canRemove: boolean;
  canChangeRoles: boolean;
}) {
  const q = useApi('/api/v1/ekubs/{id}/members', { params: { id } });
  const [managing, setManaging] = useState<string | null>(null);
  return (
    <Card>
      <Async q={q} empty={(d) => d.length === 0} emptyState={{ icon: 'users', title: 'No members yet' }}>
        {(rows) => (
          <ul className="list">
            {rows
              .slice()
              .sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
              .map((m) => {
                const me = m.position !== null && m.position === myPosition;
                const manageable = (canRemove || canChangeRoles) && m.role !== 'ORGANIZER';
                const params = { id, membershipId: m.membershipId };
                return (
                  <li key={m.membershipId}>
                    <div className="list-row">
                      <Avatar name={m.displayName} />
                      <span className="list-main">
                        <span className="list-title">
                          {m.displayName}
                          {me && <span className="badge gold">You</span>}
                          <TrustBadge trust={m.trust} />
                        </span>
                        <span className="list-meta">
                          <span>{ROLE[m.role] ?? humanizeCode(m.role)}</span>
                          {m.status !== 'ACTIVE' && m.status !== 'CONFIRMED' && (
                            <span>{MEMBER_STATUS[m.status] ?? humanizeCode(m.status)}</span>
                          )}
                          {m.standing !== 'GOOD' && (
                            <span className="late">
                              {m.standing === 'LATE' ? 'Late with a payment' : 'Stopped paying'}
                            </span>
                          )}
                          {m.phoneMasked && <span className="num">{m.phoneMasked}</span>}
                        </span>
                      </span>
                      <span className="list-end">
                        {m.position !== null && <span className="takes">Round {m.position}</span>}
                        {manageable && (
                          <button
                            className="small"
                            aria-expanded={managing === m.membershipId}
                            aria-label={`Manage ${m.displayName}`}
                            onClick={() => setManaging((s) => (s === m.membershipId ? null : m.membershipId))}
                          >
                            Manage
                          </button>
                        )}
                      </span>
                    </div>
                    {managing === m.membershipId && (
                      <div className="member-manage">
                        {canChangeRoles && (
                          <Action
                            opKey="PATCH /api/v1/ekubs/{id}/members/{membershipId}"
                            params={params}
                            label="Change role"
                            doneText="Role changed."
                          />
                        )}
                        {canRemove && (
                          <Action
                            opKey="DELETE /api/v1/ekubs/{id}/members/{membershipId}"
                            params={params}
                            label={`Remove ${m.displayName}`}
                          />
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
          </ul>
        )}
      </Async>
    </Card>
  );
}

const ROLE: Record<string, string> = { ORGANIZER: 'Organizer', GROUP_ADMIN: 'Helper', MEMBER: 'Member' };
const MEMBER_STATUS: Record<string, string> = {
  PENDING_CONFIRMATION: 'Has not confirmed yet',
  INVITED: 'Invited',
};

function Payments({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/contributions', { params: { id }, query: { limit: 100 } });
  return (
    <Async
      q={q}
      empty={(d) => d.data.length === 0}
      emptyState={{ icon: 'coins', title: 'No payments yet', body: 'They start with the first round.' }}
    >
      {(d) => {
        const rounds = [...new Set(d.data.map((o) => o.roundNumber))].sort((a, b) => b - a);
        return rounds.map((n) => {
          const rows = d.data.filter((o) => o.roundNumber === n);
          return (
            <Card
              key={n}
              title={`Round ${n}`}
              actions={
                <span className="muted">
                  {rows.filter((o) => o.settledAt).length} of {rows.length} paid
                </span>
              }
            >
              <ul className="list">
                {rows.map((o) => (
                  <li key={o.id} className="list-row">
                    <Avatar name={o.member} />
                    <span className="list-main">
                      <span className="list-title">{o.member}</span>
                      <span className="list-meta">
                        <span className={o.isLate && !o.settledAt ? 'late' : undefined}>
                          {o.settledAt
                            ? `Paid ${formatDue(o.settledAt)}`
                            : `${o.isLate ? 'Was due' : 'Due'} ${formatDue(o.dueAt)}`}
                        </span>
                        {o.evidenceClass && (
                          <span>{EVIDENCE[o.evidenceClass] ?? humanizeCode(o.evidenceClass)}</span>
                        )}
                      </span>
                    </span>
                    <span className="row-end">
                      <Money value={o.totalDue} />
                      <StatusBadge value={o.status} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        });
      }}
    </Async>
  );
}

function Payouts({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/payouts', { params: { id } });
  return (
    <Card>
      <Async
        q={q}
        empty={(d) => d.length === 0}
        emptyState={{
          icon: 'wallet',
          title: 'No payouts yet',
          body: 'Each round ends with one member receiving the pot.',
        }}
      >
        {(rows) => (
          <ul className="list">
            {rows.map((p) => (
              <li key={p.id}>
                <Link href={`/payouts/${p.id}`} className="list-row numbered">
                  <span className={`round-no ${p.status === 'COMPLETED' ? 'done' : ''}`}>
                    {p.roundNumber}
                  </span>
                  <span className="list-main">
                    <span className="list-title">{p.recipient.displayName}</span>
                    <span className="list-meta">{formatDue(p.createdAt)}</span>
                  </span>
                  <span className="row-end">
                    <Money value={p.amount} />
                    <StatusBadge value={p.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Async>
    </Card>
  );
}

function Announcements({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/announcements', { params: { id } });
  return (
    <Async
      q={q}
      empty={(d) => d.data.length === 0}
      emptyState={{
        icon: 'megaphone',
        title: 'No announcements',
        body: 'Messages from the organizer appear here.',
      }}
    >
      {(d) => (
        <Card>
          <ul className="list">
            {d.data.map((a) => (
              <li key={a.id} className="notif">
                <span className="notif-dot" />
                <div>
                  <div className="notif-title">{a.title}</div>
                  <p className="notif-body">{a.body}</p>
                </div>
                <span className="notif-meta num">{a.publishedAt ? formatDue(a.publishedAt) : ''}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Async>
  );
}

/** Join requests for a public Ekub (organizer and group admins). */
function Applications({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/applications', { params: { id } });
  return (
    <Card title="Join requests">
      <Async q={q}>
        {(d) => {
          const rows = ((d as { data?: Request[] } | null)?.data ?? []).filter((r) =>
            WAITING.includes(r.status),
          );
          if (rows.length === 0) return <p className="muted">No requests waiting.</p>;
          return (
            <ul className="requests">
              {rows.map((r) => (
                <li key={r.id}>
                  <strong>{r.applicant?.displayName ?? 'Someone new'}</strong>
                  {r.message && <p>{r.message}</p>}
                  <div className="stack tight">
                    <Action
                      opKey="POST /api/v1/applications/{id}/approve"
                      params={{ id: r.id }}
                      label="Let them in"
                    />
                    <Action
                      opKey="POST /api/v1/applications/{id}/reject"
                      params={{ id: r.id }}
                      label="Say no"
                    />
                  </div>
                </li>
              ))}
            </ul>
          );
        }}
      </Async>
    </Card>
  );
}

const WAITING = ['SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED'];
interface Request {
  id: string;
  status: string;
  message?: string | null;
  applicant?: { displayName?: string };
}
