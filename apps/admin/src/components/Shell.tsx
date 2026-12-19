'use client';

import type { ReactNode } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { humanizeCode } from '@digital-ekub/web-kit/format';
import { AppShell, type IconName, type NavGroup } from '@digital-ekub/web-kit/ui';
import { allowed, operation } from '@/lib/operations';
import { SECTIONS, type Section } from '@/lib/sections';
import { useMe } from './Providers';

const GROUPS: Section['group'][] = ['People', 'Ekub', 'Money', 'Platform'];

const ICONS: Record<string, IconName> = {
  users: 'users',
  kyc: 'shield',
  groups: 'circle',
  disputes: 'scale',
  risk: 'flag',
  approvals: 'checkCircle',
  transactions: 'list',
  payouts: 'wallet',
  refunds: 'refresh',
  reconciliation: 'copy',
  'recon-runs': 'activity',
  ledger: 'receipt',
  'trial-balance': 'scale',
  journal: 'file',
  fees: 'coins',
  plans: 'card',
  subscriptions: 'card',
  alerts: 'bell',
  'dead-letters': 'inbox',
  queues: 'activity',
  config: 'sliders',
  audit: 'eye',
  'audit-chain': 'key',
  reports: 'file',
};

function visible(s: Section, permissions: ReadonlySet<string>): boolean {
  const key = s.read ?? s.detail ?? s.pageActions?.[0];
  return key ? allowed(operation(key), permissions) : false;
}

export function Shell({ children }: { children: ReactNode }) {
  const { me, permissions } = useMe();
  const signOut = async () => {
    try {
      await call('POST', '/auth/logout');
    } catch {
      // The BFF clears the cookies even when the API session is already gone.
    }
    window.location.assign('/login');
  };
  const groups: NavGroup[] = [
    { items: [{ href: '/', label: 'Dashboard', icon: 'grid', exact: true }] },
    ...GROUPS.map((g) => ({
      title: g,
      items: SECTIONS.filter((s) => s.group === g && visible(s, permissions)).map((s) => ({
        href: `/${s.key}`,
        label: s.title,
        icon: ICONS[s.key] ?? 'list',
      })),
    })).filter((g) => g.items.length > 0),
  ];
  return (
    <AppShell
      groups={groups}
      tag="Staff"
      user={{ name: me?.email ?? 'Staff', detail: me?.roles.map(humanizeCode).join(', ') || 'No roles' }}
      onSignOut={signOut}
    >
      {children}
    </AppShell>
  );
}
