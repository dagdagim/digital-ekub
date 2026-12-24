'use client';

import { msg } from '@/i18n/translate';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { actingFor, onActingForChange, setActingFor, type ActingFor } from '@digital-ekub/web-kit/client';

/** The relative the customer is acting for right now, or null for their own account. */
export function useActingFor(): ActingFor | null {
  return useSyncExternalStore(onActingForChange, actingFor, () => null);
}

/** Switch between the customer's own account and a relative's: nothing of one is shown as the other. */
export function useSwitchAccount() {
  const qc = useQueryClient();
  const router = useRouter();
  return (who: ActingFor | null) => {
    setActingFor(who);
    qc.clear();
    router.push(who ? '/' : '/helping');
  };
}

export const RELATIONSHIP_TEXT: Record<string, string> = {
  CHILD: msg('My son or daughter'),
  SPOUSE: msg('My husband or wife'),
  SIBLING: msg('My brother or sister'),
  PARENT: msg('My mother or father'),
  RELATIVE: msg('Another relative'),
  OTHER: msg('Someone else I help'),
};
