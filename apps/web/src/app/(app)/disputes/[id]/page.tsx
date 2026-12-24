'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { formatDue } from '@/components/ekub';
import { FilePicker } from '@/components/FilePicker';
import { Action, Async, Card, Icon, Notice, PageHead, StatusBadge } from '@/components/ui';
import { errorText, useApi, useCommand } from '@/lib/api';
import { topicText } from '@/lib/form-copy';
import type { DisputeSummary } from '../page';
import { useT } from '@/i18n/I18n';

interface DisputeDetail extends DisputeSummary {
  description: string;
  resolutionSummary: string | null;
  resolvedAt: string | null;
  messages: Array<{ id: string; mine: boolean; body: string; createdAt: string }>;
  evidence: Array<{ id: string; mine: boolean; description: string | null; createdAt: string }>;
}
const OVER = ['RESOLVED', 'REJECTED', 'CLOSED', 'WITHDRAWN'];

/** One case: what was reported, the conversation with the team, and the files added to it. */
export default function Dispute() {
  const { id } = useParams<{ id: string }>();
  const t = useT();
  const q = useApi('/api/v1/disputes/{id}', { params: { id } });
  return (
    <div className="narrow-page">
      <Async q={q} lines={6}>
        {(raw) => {
          const d = raw as unknown as DisputeDetail;
          const over = OVER.includes(d.status);
          return (
            <>
              <PageHead
                title={t(topicText(d.category))}
                back={{ href: '/disputes', label: t('Disputes') }}
                meta={
                  <>
                    <StatusBadge value={d.status} />
                    <span className="num">{d.referenceCode}</span>
                    {!over && d.slaDueAt && (
                      <span>{t('We answer by {date}', { date: formatDue(d.slaDueAt) })}</span>
                    )}
                  </>
                }
              />
              {d.resolutionSummary && (
                <Notice tone="good" title={t('Our decision')}>
                  {d.resolutionSummary}
                </Notice>
              )}
              <ol className="talk">
                <li className={d.role === 'RAISER' ? 'mine' : ''}>
                  <p>{d.description}</p>
                  <time dateTime={d.createdAt}>
                    {d.role === 'RAISER' ? t('You') : t('The other side')} · {formatDue(d.createdAt)}
                  </time>
                </li>
                {d.messages.map((m) => (
                  <li key={m.id} className={m.mine ? 'mine' : ''}>
                    <p>{m.body}</p>
                    <time dateTime={m.createdAt}>
                      {m.mine ? t('You') : t('Digital Ekub')} · {formatDue(m.createdAt)}
                    </time>
                  </li>
                ))}
              </ol>
              {d.evidence.length > 0 && (
                <Card title={t('Files')}>
                  <ul className="files">
                    {d.evidence.map((e) => (
                      <li key={e.id}>
                        <Icon name="receipt" />
                        {e.description ?? (e.mine ? t('A file you added') : t('A file from the other side'))}
                        <span className="muted">{formatDue(e.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              {!over && (
                <div className="page-actions">
                  <Action
                    opKey="POST /api/v1/disputes/{id}/messages"
                    params={{ id }}
                    label={t('Write a message')}
                    primary
                    doneText={t('Sent.')}
                  />
                  <AddFile id={id} />
                  {d.role === 'RAISER' && (
                    <Action
                      opKey="POST /api/v1/disputes/{id}/withdraw"
                      params={{ id }}
                      label={t('Take it back')}
                    />
                  )}
                </div>
              )}
            </>
          );
        }}
      </Async>
    </div>
  );
}

/** A photo, screenshot or PDF for the case, scanned before anyone can open it. */
function AddFile({ id }: { id: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [fileId, setFileId] = useState<string | null>(null);
  const add = useCommand('post', '/api/v1/disputes/{id}/evidence', { onSuccess: () => setOpen(false) });
  if (!open) return <button onClick={() => setOpen(true)}>{t('Add a file')}</button>;
  return (
    <form
      className="action-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (fileId) add.mutate({ params: { id }, body: { fileId } });
      }}
    >
      <FilePicker
        id="dispute-file"
        label={t('File')}
        purpose="DISPUTE_EVIDENCE"
        hint={t('A photo, screenshot or PDF, like an SMS or a bank receipt.')}
        onReady={setFileId}
      />
      {add.error && (
        <Notice tone="bad" role="alert">
          {errorText(add.error)}
        </Notice>
      )}
      <div className="form-actions">
        <button type="submit" className="primary" disabled={!fileId || add.isPending}>
          {t('Add it to the case')}
        </button>
        <button type="button" className="ghost" onClick={() => setOpen(false)}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  );
}
