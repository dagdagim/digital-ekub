'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { formatDue } from '@/components/ekub';
import { Async, Avatar, Card, Money, Notice, PageHead } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';
import { useT, type T } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

interface Owed {
  obligationId: string;
  roundNumber: number;
  member: string;
  dueAt: string;
  daysOverdue: number;
  remaining: { amount: string; currency: string };
  awaitingConfirmation: boolean;
}
interface Event {
  id: string;
  occurredAt: string;
  action: string;
}

/** One Ekub from the organizer's side: who still owes, what happened, and CSV reports. */
export default function OrganizerEkub() {
  const { id } = useParams<{ id: string }>();
  const t = useT();
  const group = useApi('/api/v1/ekubs/{id}', { params: { id } });
  const outstanding = useApi('/api/v1/organizer/ekubs/{id}/outstanding', { params: { id } });
  const activity = useApi('/api/v1/organizer/ekubs/{id}/activity', { params: { id } });
  return (
    <>
      <PageHead
        title={t('Payments and reports')}
        back={{ href: '/organizer', label: t('Organise') }}
        sub={<Link href={`/ekubs/${id}`}>{group.data?.name ?? t('Open the Ekub')}</Link>}
      />
      <div className="split">
        <div>
          <Card id="owes" title={t('Who still owes')}>
            <Async
              q={outstanding}
              empty={(d) => rowsOf<Owed>(d).length === 0}
              emptyState={{ icon: 'checkCircle', title: t('Nobody owes anything'), tone: 'good' }}
            >
              {(d) => (
                <ul className="list">
                  {rowsOf<Owed>(d).map((o) => (
                    <li key={o.obligationId} className="list-row">
                      <Avatar name={o.member} />
                      <span className="list-main">
                        <span className="list-title">{o.member}</span>
                        <span className="list-meta">
                          <span>{t('Round {n}', { n: o.roundNumber })}</span>
                          <span className={o.daysOverdue > 0 ? 'late' : undefined}>
                            {o.daysOverdue > 0
                              ? o.daysOverdue === 1
                                ? t('1 day late')
                                : t('{n} days late', { n: o.daysOverdue })
                              : t('Due {date}', { date: formatDue(o.dueAt) })}
                          </span>
                          {o.awaitingConfirmation && <span>{t('Says they paid, not confirmed yet')}</span>}
                        </span>
                      </span>
                      <span className="list-end">
                        <Money value={o.remaining} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Async>
          </Card>
          <Card id="activity" title={t('What happened')}>
            <Async
              q={activity}
              empty={(d) => rowsOf<Event>(d).length === 0}
              emptyState={{ icon: 'clock', title: t('Nothing yet') }}
            >
              {(d) => (
                <ol className="happened">
                  {rowsOf<Event>(d).map((e) => (
                    <li key={e.id}>
                      <span>{eventText(e.action, t)}</span>
                      <time dateTime={e.occurredAt}>{formatDue(e.occurredAt)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </Async>
          </Card>
        </div>
        <Card id="reports" title={t('Reports')}>
          <Reports id={id} />
        </Card>
      </div>
    </>
  );
}

const rowsOf = <T,>(d: unknown): T[] => (d as { data?: T[] } | null)?.data ?? [];

const EVENTS: Record<string, string> = {
  'application.approved': msg('A join request was accepted'),
  'application.rejected': msg('A join request was declined'),
  'application.submitted': msg('Someone asked to join'),
  'application.withdrawn': msg('A join request was taken back'),
  'contribution.confirmed': msg('A payment was confirmed'),
  'contribution.payment_started': msg('A member started a payment'),
  'contribution.recorded_offplatform': msg('A member said they paid'),
  'ekub.activated': msg('The Ekub started'),
  'ekub.announcement_posted': msg('An announcement was posted'),
  'ekub.created': msg('The Ekub was created'),
  'ekub.positions_assigned': msg('The payout order was set'),
  'ekub.rule_change_applied': msg('A rule was changed'),
  'ekub.rule_change_proposed': msg('A rule change was proposed'),
  'ekub.submitted': msg('The Ekub was submitted'),
  'ekub.updated': msg('The details were edited'),
  'invitation.accepted': msg('A member joined by invitation'),
  'invitation.created': msg('An invitation was created'),
  'invitation.revoked': msg('An invitation was withdrawn'),
  'membership.confirmed': msg('A member confirmed their place'),
  'membership.exited': msg('A member left'),
  'membership.removed': msg('A member was removed'),
  'membership.role_changed': msg('A member’s role changed'),
  'obligation.defaulted': msg('A payment was marked as unpaid'),
};

/** An audit action in words; an action this page does not know yet reads as its own name. */
function eventText(action: string, t: T): string {
  const words = action.replace(/[._]/g, ' ');
  return t(EVENTS[action] ?? words.charAt(0).toUpperCase() + words.slice(1));
}

const TYPES = ['CONTRIBUTION_STATEMENT', 'ROUND_SUMMARY', 'MEMBER_STANDING'] as const;
const TYPE_TEXT: Record<(typeof TYPES)[number], string> = {
  CONTRIBUTION_STATEMENT: msg('All payments'),
  ROUND_SUMMARY: msg('Summary of each round'),
  MEMBER_STANDING: msg('How each member is doing'),
};

/** Reports run in the background; the page follows the job until the download link is ready. */
function Reports({ id }: { id: string }) {
  const t = useT();
  const [type, setType] = useState<(typeof TYPES)[number]>('CONTRIBUTION_STATEMENT');
  const [reportId, setReportId] = useState<string | null>(null);
  const create = useCommand('post', '/api/v1/organizer/ekubs/{id}/reports', { invalidates: [] });
  const report = useApi(
    '/api/v1/organizer/reports/{id}',
    { params: { id: reportId ?? '' } },
    {
      enabled: reportId !== null,
      refetchInterval: (q) => {
        const status = (q.state.data as { status?: string } | null | undefined)?.status;
        return status === 'QUEUED' || status === 'RUNNING' ? 2000 : false;
      },
    },
  );
  return (
    <>
      <p className="muted">
        {t('A spreadsheet (CSV) of this Ekub. Your plan decides which ones you can create.')}
      </p>
      <div className="stack">
        <div className="field">
          <label htmlFor="report-type">{t('Report')}</label>
          <select
            id="report-type"
            value={type}
            onChange={(e) => setType(e.target.value as (typeof TYPES)[number])}
          >
            {TYPES.map((k) => (
              <option key={k} value={k}>
                {t(TYPE_TEXT[k])}
              </option>
            ))}
          </select>
        </div>
        <button
          className="primary"
          disabled={create.isPending}
          onClick={() =>
            create.mutate(
              { params: { id }, body: { type } as never },
              { onSuccess: (r) => setReportId((r as { id?: string } | null)?.id ?? null) },
            )
          }
        >
          {t('Create report')}
        </button>
      </div>
      {create.error && (
        <Notice tone="bad" role="alert">
          {errorText(create.error)}
        </Notice>
      )}
      {reportId && (
        <Async q={report}>
          {(r) => {
            const { status, downloadUrl } = (r ?? {}) as { status?: string; downloadUrl?: string | null };
            if (downloadUrl)
              return (
                <Notice tone="good" title={t('Your report is ready')}>
                  <a href={downloadUrl}>{t('Download it')}</a> {t('within a minute, or create it again.')}
                </Notice>
              );
            return (
              <Notice tone={status === 'FAILED' ? 'bad' : 'plain'}>
                {status === 'FAILED'
                  ? t('The report could not be made. Try again.')
                  : t('Making your report…')}
              </Notice>
            );
          }}
        </Async>
      )}
    </>
  );
}
