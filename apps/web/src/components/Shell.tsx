'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { useApi } from '@/lib/api';
import { useMe } from './Providers';

interface NavItem {
  href: string;
  label: string;
}

const MAIN: NavItem[] = [
  { href: '/', label: 'Home' },
  { href: '/ekubs', label: 'My Ekubs' },
  { href: '/contributions', label: 'Contributions' },
  { href: '/notifications', label: 'Notifications' },
  { href: '/invitations', label: 'Join with a code' },
  { href: '/discover', label: 'Discover' },
  { href: '/disputes', label: 'Disputes' },
];

const ORGANIZER: NavItem[] = [
  { href: '/organizer', label: 'Organizer dashboard' },
  { href: '/ekubs/new', label: 'Create an Ekub' },
];

const ACCOUNT: NavItem[] = [
  { href: '/profile', label: 'Profile & verification' },
  { href: '/payout-accounts', label: 'Payout accounts' },
  { href: '/security', label: 'Sessions & devices' },
  { href: '/subscription', label: 'Subscription' },
];

/**
 * Role-based navigation: organizer tools appear only for customers the API says may organise
 * (`capabilities.canOrganize`). The API enforces the same rule on every call.
 */
export function Shell({ children }: { children: ReactNode }) {
  const me = useMe();
  const pathname = usePathname();
  const inbox = useApi('/api/v1/notifications', { query: { unreadOnly: true } }, { refetchInterval: 60_000 });
  const unread = inbox.data?.unreadCount ?? 0;

  const signOut = async () => {
    try {
      await call('POST', '/auth/logout');
    } finally {
      window.location.assign('/login');
    }
  };

  const link = (item: NavItem) => {
    const active =
      item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link key={item.href} href={item.href} className={active ? 'active' : ''}>
        {item.label}
        {item.href === '/notifications' && unread > 0 && <span className="badge warn"> {unread}</span>}
      </Link>
    );
  };

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <Link href="/" className="brand">
          Digital Ekub
        </Link>
        <div className="nav-group">{MAIN.map(link)}</div>
        {me.capabilities.canOrganize && (
          <div className="nav-group">
            <h2>Organizer</h2>
            {ORGANIZER.map(link)}
          </div>
        )}
        <div className="nav-group">
          <h2>Account</h2>
          {ACCOUNT.map(link)}
        </div>
        <div className="nav-foot">
          <span className="muted">{me.profile?.displayName ?? me.phoneMasked}</span>
          <button className="link" onClick={signOut}>
            Sign out
          </button>
        </div>
      </nav>
      <main className="content">{children}</main>
    </div>
  );
}
