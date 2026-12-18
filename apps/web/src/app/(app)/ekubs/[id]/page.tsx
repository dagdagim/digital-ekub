'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Action, Async, Card, PageHead, Rows, Value } from '@/components/ui';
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
    <Async q={group}>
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
        return (
          <>
            <PageHead
              title={g.name}
              back={{ href: '/ekubs', label: 'My Ekubs' }}
              sub={
                <>
                  {g.referenceCode} · <Value value={g.status} /> · organised by {g.organizer.displayName}
                  {g.organizer.verified ? ' (verified)' : ''}
                </>
              }
            />
            <div className="grid-2">
              <Card title="Overview">
                <Value
                  value={{
                    payoutPerRound: g.payoutPerRound,
                    members: g.memberCount,
                    currentRound: g.progress?.currentRound ?? null,
                    roundsCompleted: g.progress?.roundsCompleted ?? null,
                    myRole: g.myMembership?.role ?? null,
                    myPosition: g.myMembership?.position ?? null,
                    myStatus: g.myMembership?.status ?? null,
                  }}
                />
              </Card>
              {actions.length > 0 && (
                <Card title="What you can do">
                  <div className="stack">
                    {actions.map((a) => (
                      <Action
                        key={a}
                        opKey={GROUP_ACTIONS[a]!.op}
                        params={{ id }}
                        initial={g}
                        label={GROUP_ACTIONS[a]!.label}
                      />
                    ))}
                    {g.allowedActions.includes('REVIEW_APPLICATIONS') && <Applications id={id} />}
                  </div>
                </Card>
              )}
            </div>
            <div className="tabs" role="tablist">
              {visible.map((t) => (
                <button key={t} role="tab" aria-selected={t === active} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </div>
            {active === 'Rounds' && <Rounds id={id} />}
            {active === 'Members' && (
              <Members
                id={id}
                canRemove={g.allowedActions.includes('REMOVE_MEMBER')}
                canChangeRoles={g.allowedActions.includes('CHANGE_ROLES')}
              />
            )}
            {active === 'Contributions' && <Contributions id={id} />}
            {active === 'Payouts' && <Payouts id={id} />}
            {active === 'Announcements' && <Announcements id={id} />}
            {active === 'Rules' && (
              <Card>
                <Value value={g.rules} />
              </Card>
            )}
          </>
        );
      }}
    </Async>
  );
}

function Rounds({ id }: { id: string }) {
  const q = useApi('/api/v1/ekubs/{id}/rounds', { params: { id } });
  return (
    <Async q={q} empty={(d) => d.length === 0}>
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
  canRemove,
  canChangeRoles,
}: {
  id: string;
  canRemove: boolean;
  canChangeRoles: boolean;
}) {
  const q = useApi('/api/v1/ekubs/{id}/members', { params: { id } });
  return (
    <Async q={q} empty={(d) => d.length === 0}>
      {(rows) => (
        <>
          <Rows rows={rows} columns={['displayName', 'role', 'status', 'position', 'standing', 'joinedAt']} />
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
    <Async q={q} empty={(d) => d.data.length === 0}>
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
    <Async q={q} empty={(d) => d.length === 0}>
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
    <Async q={q} empty={(d) => d.data.length === 0}>
      {(d) => (
        <div className="stack">
          {d.data.map((a) => (
            <Card key={a.id} title={a.title}>
              <p>{a.body}</p>
              <p className="muted">
                <Value value={a.publishedAt} />
              </p>
            </Card>
          ))}
        </div>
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
            <Value value={d} />
            <div className="page-actions">
              <Action opKey="POST /api/v1/applications/{id}/approve" label="Approve a request" />
              <Action opKey="POST /api/v1/applications/{id}/reject" label="Decline a request" />
            </div>
          </>
        )}
      </Async>
    </Card>
  );
}
