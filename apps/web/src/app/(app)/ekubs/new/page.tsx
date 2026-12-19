'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Action, EmptyState, Notice, PageHead } from '@/components/ui';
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
    <div className="narrow-form">
      <PageHead
        title="Create an Ekub"
        back={{ href: '/ekubs', label: 'My Ekubs' }}
        sub="It starts as a draft that only you can see. Invite members, then submit it for review."
      />
      <Notice tone="plain" title="Rules are fixed once members join">
        You can edit the draft freely. After members accept the agreement, any change needs their consent.
      </Notice>
      <Action
        opKey="POST /api/v1/ekubs"
        label="Create draft"
        collapsed={false}
        onDone={(r) => {
          const id = (r as { id?: string } | null)?.id;
          if (id) router.push(`/ekubs/${id}`);
        }}
      />
    </div>
  );
}
