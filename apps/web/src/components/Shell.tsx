'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { AppShell, Icon, ThemeSwitch, type NavGroup } from '@digital-ekub/web-kit/ui';
import { useApi } from '@/lib/api';
import { useMe } from './Providers';

/**
 * Role-based navigation: organizer tools appear only for customers the API says may organise
 * (`capabilities.canOrganize`). The API enforces the same rule on every call.
 */
export function Shell({ children }: { children: ReactNode }) {
  const me = useMe();
  const inbox = useApi('/api/v1/notifications', { query: { unreadOnly: true } }, { refetchInterval: 60_000 });
  const unread = inbox.data?.unreadCount ?? 0;

  const signOut = async () => {
    try {
      await call('POST', '/auth/logout');
    } finally {
      window.location.assign('/login');
    }
  };

  const groups: NavGroup[] = [
    {
      items: [
        { href: '/', label: 'Home', icon: 'home', exact: true },
        { href: '/ekubs', label: 'My Ekubs', icon: 'circle' },
        { href: '/contributions', label: 'Contributions', icon: 'coins' },
        { href: '/notifications', label: 'Notifications', icon: 'bell', badge: unread },
        { href: '/invitations', label: 'Join with a code', icon: 'key' },
        { href: '/discover', label: 'Discover', icon: 'compass' },
        { href: '/disputes', label: 'Disputes', icon: 'scale' },
      ],
    },
    ...(me.capabilities.canOrganize
      ? [
          {
            title: 'Organizer',
            items: [
              { href: '/organizer', label: 'Organizer dashboard', icon: 'briefcase' as const },
              { href: '/ekubs/new', label: 'Create an Ekub', icon: 'plus' as const },
            ],
          },
        ]
      : []),
    {
      title: 'Account',
      items: [
        { href: '/profile', label: 'Profile & verification', icon: 'user' },
        { href: '/payout-accounts', label: 'Payout accounts', icon: 'bank' },
        { href: '/security', label: 'Sessions & devices', icon: 'shield' },
        { href: '/subscription', label: 'Subscription', icon: 'card' },
      ],
    },
  ];

  return (
    <AppShell
      groups={groups}
      user={{ name: me.profile?.displayName ?? 'My account', detail: me.phoneMasked ?? undefined }}
      onSignOut={signOut}
      railExtra={<ThemeSwitch />}
      topbar={
        <Link
          href="/notifications"
          className="button"
          aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        >
          <Icon name="bell" />
          {unread > 0 && <span className="count-badge">{unread > 99 ? '99+' : unread}</span>}
        </Link>
      }
    >
      {children}
    </AppShell>
  );
}
