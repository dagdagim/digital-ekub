'use client';

import { useParams } from 'next/navigation';
import { PaymentSheet } from '@/components/PaymentSheet';
import { Async, PageHead } from '@/components/ui';
import { useApi } from '@/lib/api';
import { useT } from '@/i18n/I18n';

/** The organizer's payment table for one Ekub; it refreshes itself so boxes turn green as you confirm. */
export default function PaymentSheetPage() {
  const { id } = useParams<{ id: string }>();
  const t = useT();
  const q = useApi('/api/v1/ekubs/{id}/payment-sheet', { params: { id } }, { refetchInterval: 30_000 });
  return (
    <>
      <PageHead
        title={t('Payment table')}
        sub={q.data?.group.name}
        back={{ href: `/ekubs/${id}`, label: t('Ekub') }}
      />
      <Async
        q={q}
        lines={8}
        empty={(d) => d.rounds.length === 0}
        emptyState={{
          icon: 'grid',
          title: t('No rounds yet'),
          body: t('The table fills in once the Ekub starts.'),
        }}
      >
        {(d) => <PaymentSheet d={d} />}
      </Async>
    </>
  );
}
