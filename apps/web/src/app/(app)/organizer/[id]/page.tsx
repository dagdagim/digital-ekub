'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Async, Card, PageHead, Value } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';

/** One Ekub from the organizer's side: who still owes, recent activity, and CSV reports. */
export default function OrganizerEkub() {
  const { id } = useParams<{ id: string }>();
  const outstanding = useApi('/api/v1/organizer/ekubs/{id}/outstanding', { params: { id } });
  const activity = useApi('/api/v1/organizer/ekubs/{id}/activity', { params: { id } });
  return (
    <>
      <PageHead
        title="Organizer view"
        back={{ href: '/organizer', label: 'Organizer dashboard' }}
        sub={<Link href={`/ekubs/${id}`}>Open the Ekub</Link>}
      />
      <div className="grid-2">
        <Card title="Outstanding">
          <Async q={outstanding}>{(d) => <Value value={d} />}</Async>
        </Card>
        <Card title="Reports">
          <Reports id={id} />
        </Card>
      </div>
      <Card title="Recent activity">
        <Async q={activity}>{(d) => <Value value={d} />}</Async>
      </Card>
    </>
  );
}

const TYPES = ['CONTRIBUTION_STATEMENT', 'ROUND_SUMMARY', 'MEMBER_STANDING'] as const;

/** Reports run in the background; the page follows the job until the download link is ready. */
function Reports({ id }: { id: string }) {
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
        Your plan decides which reports you can create. Download links expire after a minute.
      </p>
      <div className="row">
        <select value={type} onChange={(e) => setType(e.target.value as (typeof TYPES)[number])}>
          {TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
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
          Create report
        </button>
      </div>
      {create.error && <p className="error">{errorText(create.error)}</p>}
      {reportId && <Async q={report}>{(r) => <Value value={r} />}</Async>}
    </>
  );
}
