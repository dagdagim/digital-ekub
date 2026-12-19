'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Action, Async, Card, Icon, PageHead, StatusBadge } from '@/components/ui';
import { formatDue } from '@/components/ekub';
import { useApi } from '@/lib/api';
import { topicText } from '@/lib/form-copy';

/** Not described in the contract; what disputes.service.ts returns. */
export interface DisputeSummary {
  id: string;
  referenceCode: string;
  category: string;
  status: string;
  role: 'RAISER' | 'RESPONDENT';
  createdAt: string;
  slaDueAt: string | null;
}

/** Problems the customer raised, or that were raised about them. */
export default function Disputes() {
  const router = useRouter();
  const q = useApi('/api/v1/disputes', { query: { limit: 50 } });
  const ekubs = useApi('/api/v1/ekubs', { query: { limit: 50 } });
  const groups = (ekubs.data?.data ?? []).map((g) => [g.id, g.name] as const);
  return (
    <div className="narrow-page">
      <PageHead
        title="Disputes"
        sub="Something wrong with a payment, a pot or an Ekub? Tell us and our team looks into it."
      />
      <div className="page-actions">
        <Action
          opKey="POST /api/v1/disputes"
          label="Report a problem"
          primary
          copy={
            groups.length > 0 ? { fields: { groupId: { label: 'Which Ekub', options: groups } } } : undefined
          }
          onDone={(r) => {
            const id = (r as { id?: string } | null)?.id;
            if (id) router.push(`/disputes/${id}`);
          }}
        />
      </div>
      <Card>
        <Async
          q={q}
          empty={(d) => listOf(d).length === 0}
          emptyState={{ icon: 'scale', title: 'No disputes', body: 'Anything you report is kept here.' }}
        >
          {(d) => (
            <ul className="list">
              {listOf(d).map((x) => (
                <li key={x.id}>
                  <Link href={`/disputes/${x.id}`} className="list-row no-lead">
                    <span className="list-main">
                      <span className="list-title">{topicText(x.category)}</span>
                      <span className="list-meta">
                        <span>{x.role === 'RAISER' ? 'Reported by you' : 'Reported about you'}</span>
                        <span>{formatDue(x.createdAt)}</span>
                        <span className="num">{x.referenceCode}</span>
                      </span>
                    </span>
                    <span className="list-end">
                      <StatusBadge value={x.status} />
                      <Icon name="chevronRight" className="chev" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Async>
      </Card>
    </div>
  );
}

const listOf = (d: unknown) => (d as { data?: DisputeSummary[] } | null)?.data ?? [];
