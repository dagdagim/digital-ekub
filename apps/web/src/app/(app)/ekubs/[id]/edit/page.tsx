'use client';

import { useParams, useRouter } from 'next/navigation';
import { EkubForm } from '@/components/EkubForm';
import { Async, EmptyState, PageHead } from '@/components/ui';
import { useApi } from '@/lib/api';
import { fromGroup } from '@/lib/ekub-draft';
import { useT } from '@/i18n/I18n';

const EDITABLE = ['DRAFT', 'RECRUITING', 'READY'];

/** The organizer changes an Ekub that has not started. The API refuses what members already fixed. */
export default function EditEkub() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const t = useT();
  const q = useApi('/api/v1/ekubs/{id}', { params: { id } }, { refetchOnWindowFocus: false });
  return (
    <Async q={q} lines={6}>
      {(g) => (
        <>
          <PageHead title={t('Edit details and rules')} back={{ href: `/ekubs/${id}`, label: g.name }} />
          {EDITABLE.includes(g.status) && g.myMembership?.role === 'ORGANIZER' ? (
            <EkubForm
              initial={fromGroup(g)}
              edit={{ id, etag: g.etag }}
              submitLabel={t('Save changes')}
              onDone={() => router.push(`/ekubs/${id}`)}
            />
          ) : (
            <EmptyState
              icon="lock"
              title={t('This Ekub cannot be edited here')}
              body={t(
                'Only the organizer can change it, and only before the first round starts. After that, a new rule needs the members’ consent.',
              )}
            />
          )}
        </>
      )}
    </Async>
  );
}
