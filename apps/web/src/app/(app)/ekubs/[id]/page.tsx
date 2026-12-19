'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { formatDue, frequencyText, formatDay, RulesSummary } from '@/components/ekub';
import {
  Action,
  Async,
  Avatar,
  Card,
  Icon,
  Money,
  PageHead,
  Rows,
  Stat,
  Stats,
  StatusBadge,
  TabPanel,
  Tabs,
  Value,
} from '@/components/ui';
import { formatMoney, humanizeCode } from '@digital-ekub/web-kit/format';
import { useApi } from '@/lib/api';
import { GROUP_ACTIONS } from '@/lib/operations';

const TABS = ['Rounds', 'Members', 'Contributions', 'Payouts', 'Announcements', 'Rules'] as const;
type Tab = (typeof TABS)[number];

/** One Ekub: progress, its rounds, members and money, and the actions the API offers. */
export default function EkubPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>('Rounds');
  const group = useApi('/api/v1/ekubs/{id}', { params: { id } });

  return (
    <Async q={group} lines={6}>
      {(g) => {
        const actions = g.allowedActions.filter((a) => GROUP_ACTIONS[a]);
        const member = g.access === 'MEMBER';
        const visible = TABS.filter((t) => {
          if (t === 'Rounds') return g.allowedActions.includes('VIEW_ROUNDS');
          if (t === 'Members' || t === 'Announcements')
            return g.allowedActions.includes(`VIEW_${t.toUpperCase()}`);
          return member || t === 'Rules';
        });
        const active = visible.includes(tab) ? tab : (visible[0] ?? 'Rules');
        const rounds = g.rules.numberOfRounds;
        const current = g.progress?.currentRound ?? null;
        const done = g.progress?.roundsCompleted ?? 0;
        const myPosition = g.myMembership?.position ?? null;
        return (
          <>
            <PageHead
              title={g.name}
              back={{ href: '/ekubs', label: 'My Ekubs' }}
              meta={
                <>
                  <StatusBadge value={g.status} />
                  <span className="ref">{g.referenceCode}</span>
                  <span>
                    Organised by {g.organizer.displayName}
                    {g.organizer.verified && (
                      <span className="verified">
                        {' '}
                        <Icon name="shield" /> verified
                      </span>
                    )}
                  </span>
                </>
              }
              sub={g.description ?? undefined}
            />

            <Stats label="Key figures">
              <Stat
                label="Pot each round"
                value={<Money value={g.payoutPerRound} size="lg" />}
                note={`${g.rules.numberOfRounds} payments of ${formatMoney(g.rules.contribution)}`}
                tone="accent"
              />
              <Stat
                label="You pay"
                value={<Money value={g.rules.contribution} />}
                note={frequencyText(g.rules.frequency)}
              />
              <Stat
                label="Members"
                value={
                  <span className="num">
                    {g.memberCount}
                    <span className="muted"> / {g.rules.maxMembers}</span>
                  </span>
                }
                note={
                  <progress className="meter" value={g.memberCount} max={Math.max(g.rules.maxMembers, 1)}>
                    {g.memberCount} of {g.rules.maxMembers}
                  </progress>
                }
              />
              <Stat
                label={current ? 'Round' : 'Starts'}
                value={
                  current ? (
                    <span className="num">
                      {current}
                      <span className="muted"> of {rounds}</span>
                    </span>
                  ) : (
                    formatDay(g.rules.startDate)
                  )
                }
                note={current ? `${done} completed` : `${rounds} rounds`}
              />
              {myPosition !== null && (
                <Stat
                  label="Your turn"
                  value={<span className="position mine">#{myPosition}</span>}
                  note={`You receive the pot in round ${myPosition}`}
                />
              )}
            </Stats>

            <div className="ekub-layout">
              {actions.length > 0 && (
                <aside className="ekub-actions" aria-label="Actions">
                  <Card title="What you can do">
                    <div className="stack tight">
                      {actions.map((a, i) => (
                        <Action
                          key={a}
                          opKey={GROUP_ACTIONS[a]!.op}
                          params={{ id }}
                          initial={g}
                          label={GROUP_ACTIONS[a]!.label}
                          primary={i === 0}
                        />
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
                  {active === 'Rounds' && <Rounds id={id} />}
                  {active === 'Members' && (
                    <Members
                      id={id}
                      myPosition={myPosition}
                      canRemove={g.allowedActions.includes('REMOVE_MEMBER')}
                      canChangeRoles={g.allowedActions.includes('CHANGE_ROLES')}
                    />
                  )}
                  {active === 'Contributions' && <Contributions id={id} />}
                  {active === 'Payouts' && <Payouts id={id} />}
                  {active === 'Announcements' && <Announcements id={id} />}
                  {active === 'Rules' && (
                    <Card>
                      <RulesSummary rules={g.rules} payoutPerRound={g.payoutPerRound} />
                    </Card>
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

function Rounds({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/rounds', { params: { id } });
  return (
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
        <Rows
          rows={rows}
          columns={[
            'roundNumber',
            'status',
            'recipient',
            'contributionDeadline',
            'scheduledPayoutAt',
            'collected',
            'outstandingCount',
          ]}
        />
      )}
    </Async>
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
  return (
    <Async q={q} empty={(d) => d.length === 0} emptyState={{ icon: 'users', title: 'No members yet' }}>
      {(rows) => (
        <>
          <Card>
            <ul className="list">
              {rows
                .slice()
                .sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
                .map((m) => (
                  <li key={m.membershipId} className="list-row member-row">
                    <Avatar name={m.displayName} />
                    <span className="list-main">
                      <span className="list-title">{m.displayName}</span>
                      <span className="list-meta">
                        <StatusBadge value={m.status} />
                        <span>{humanizeCode(m.role)}</span>
                        {m.standing !== 'GOOD' && <span className="late">{m.standing.toLowerCase()}</span>}
                        <span>Joined {formatDue(m.joinedAt)}</span>
                        {m.phoneMasked && <span className="mono">{m.phoneMasked}</span>}
                      </span>
                    </span>
                    <span className="list-end">
                      {m.position !== null && (
                        <span
                          className={`position ${m.position === myPosition ? 'mine' : ''}`}
                          title={`Receives the pot in round ${m.position}`}
                        >
                          #{m.position}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
            </ul>
          </Card>
          {(canRemove || canChangeRoles) && (
            <div className="page-actions">
              {canChangeRoles && (
                <Action
                  opKey="PATCH /api/v1/ekubs/{id}/members/{membershipId}"
                  params={{ id }}
                  label="Change a member's role"
                />
              )}
              {canRemove && (
                <Action
                  opKey="DELETE /api/v1/ekubs/{id}/members/{membershipId}"
                  params={{ id }}
                  label="Remove a member"
                />
              )}
            </div>
          )}
        </>
      )}
    </Async>
  );
}

function Contributions({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/contributions', { params: { id }, query: { limit: 100 } });
  return (
    <Async
      q={q}
      empty={(d) => d.data.length === 0}
      emptyState={{ icon: 'coins', title: 'No contributions yet', body: 'They start with the first round.' }}
    >
      {(d) => (
        <Rows
          rows={d.data}
          columns={['roundNumber', 'member', 'status', 'totalDue', 'dueAt', 'settledAt', 'evidenceClass']}
        />
      )}
    </Async>
  );
}

function Payouts({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/payouts', { params: { id } });
  return (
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
        <Rows
          rows={rows}
          columns={['roundNumber', 'recipient', 'amount', 'status', 'createdAt']}
          href={(r) => `/payouts/${r.id}`}
        />
      )}
    </Async>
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
        {(d) => (
          <>
            <RowsOrValue value={d} />
            <div className="stack tight">
              <Action opKey="POST /api/v1/applications/{id}/approve" label="Approve a request" />
              <Action opKey="POST /api/v1/applications/{id}/reject" label="Decline a request" />
            </div>
          </>
        )}
      </Async>
    </Card>
  );
}

function RowsOrValue({ value }: { value: unknown }) {
  const rows = Array.isArray(value) ? value : (value as { data?: unknown[] } | null)?.data;
  if (Array.isArray(rows) && rows.length === 0) return <p className="muted">No requests waiting.</p>;
  return <Value value={value} />;
}
