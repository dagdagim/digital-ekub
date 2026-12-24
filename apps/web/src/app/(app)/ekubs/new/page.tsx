'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EkubForm } from '@/components/EkubForm';
import { EmptyState, PageHead } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useT } from '@/i18n/I18n';

/** Organizers create a draft Ekub; it is reviewed before members can join (docs/06). */
export default function NewEkub() {
  const me = useMe();
  const t = useT();
  const router = useRouter();
  if (!me.capabilities.canOrganize) {
    return (
      <>
        <PageHead title={t('Create an Ekub')} back={{ href: '/ekubs', label: t('My Ekubs') }} />
        <EmptyState
          icon="shield"
          title={t('Verify your identity to organise')}
          body={t(
            'Organizers are verified first, so members know who holds the group together. Submit your ID in your profile; it is usually reviewed within a day.',
          )}
          action={
            <Link href="/profile" className="button primary small">
              {t('Go to verification')}
            </Link>
          }
        />
      </>
    );
  }
  return (
    <>
      <PageHead title={t('Create an Ekub')} back={{ href: '/ekubs', label: t('My Ekubs') }} />
      <EkubForm submitLabel={t('Create draft')} onDone={(id) => router.push(`/ekubs/${id}`)} />
    </>
  );
}
