'use client';

import { useRouter } from 'next/navigation';
import { Action, PageHead } from '@/components/ui';
import { useMe } from '@/components/Providers';

/** Organizers create a draft Ekub; it is reviewed before members can join (docs/06). */
export default function NewEkub() {
  const me = useMe();
  const router = useRouter();
  if (!me.capabilities.canOrganize) {
    return (
      <p className="muted">
        Your account cannot organise an Ekub yet. Check your verification and plan in your profile.
      </p>
    );
  }
  return (
    <>
      <PageHead
        title="Create an Ekub"
        back={{ href: '/ekubs', label: 'My Ekubs' }}
        sub="It starts as a draft. Invite members, then submit it for review."
      />
      <Action
        opKey="POST /api/v1/ekubs"
        label="Create draft"
        collapsed={false}
        onDone={(r) => {
          const id = (r as { id?: string } | null)?.id;
          if (id) router.push(`/ekubs/${id}`);
        }}
      />
    </>
  );
}
