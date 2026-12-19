'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EkubForm } from '@/components/EkubForm';
import { EmptyState, PageHead } from '@/components/ui';
import { useMe } from '@/components/Providers';

/** Organizers create a draft Ekub; it is reviewed before members can join (docs/06). */
export default function NewEkub() {
  const me = useMe();
  const router = useRouter();
  if (!me.capabilities.canOrganize) {
    return (
      <>
        <PageHead title="Create an Ekub" back={{ href: '/ekubs', label: 'My Ekubs' }} />
        <EmptyState
          icon="shield"
          title="Verify your identity to organise"
          body="Organizers are verified first, so members know who holds the group together. Submit your ID in your profile; it is usually reviewed within a day."
          action={
            <Link href="/profile" className="button primary small">
              Go to verification
            </Link>
          }
        />
      </>
    );
  }
  return (
    <>
      <PageHead title="Create an Ekub" back={{ href: '/ekubs', label: 'My Ekubs' }} />
      <EkubForm submitLabel="Create draft" onDone={(id) => router.push(`/ekubs/${id}`)} />
    </>
  );
}
