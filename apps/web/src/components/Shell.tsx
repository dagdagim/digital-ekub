'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import {
  Avatar,
  GuideButton,
  Icon,
  ScreenGuide,
  ThemeSwitch,
  Wordmark,
  type IconName,
} from '@digital-ekub/web-kit/ui';
import { useApi } from '@/lib/api';
import { useT } from '@/i18n/I18n';
import { LanguageSwitch } from '@/i18n/LanguageSwitch';
import { GUIDES } from '@/lib/guides';
import { ActingBanner } from './ActingBanner';
import { useMe } from './Providers';

interface Place {
  href: string;
  label: string;
  icon: IconName;
  /** Other paths that belong to this place. */
  also?: string[];
}

function isHere(p: Place, pathname: string): boolean {
  if (p.href === '/') return pathname === '/';
  return [p.href, ...(p.also ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
}

/**
 * The frame of the customer app. Wide screens get one bar with the four places people go; phones
 * get the same places as a tab bar under the thumb. Everything about the account is one menu.
 * Organizer tools appear only for customers the API says may organise (`capabilities.canOrganize`);
 * the API enforces the same rule on every call.
 */
export function Shell({ children }: { children: ReactNode }) {
  const me = useMe();
  const pathname = usePathname();
  const inbox = useApi('/api/v1/notifications', { query: { unreadOnly: true } }, { refetchInterval: 60_000 });
  const unread = inbox.data?.unreadCount ?? 0;
  const canOrganize = me.capabilities.canOrganize;
  const t = useT();

  const places: Place[] = [
    { href: '/', label: t('Home'), icon: 'home' },
    { href: '/ekubs', label: t('My Ekubs'), icon: 'circle' },
    { href: '/contributions', label: t('Payments'), icon: 'coins', also: ['/payouts'] },
    ...(canOrganize ? [{ href: '/organizer', label: t('Organise'), icon: 'briefcase' as const }] : []),
    { href: '/discover', label: t('Discover'), icon: 'compass', also: ['/videos'] },
  ];
  const tabs: Place[] = [
    places[0]!,
    { ...places[1]!, label: t('Ekubs') },
    { href: '/invitations', label: t('Join'), icon: 'key' },
    places[2]!,
  ];

  return (
    <div className="frame">
      <a href="#main" className="skip-link">
        {t('Skip to content')}
      </a>
      <header className="bar">
        <div className="bar-inner">
          <Wordmark />
          <nav className="bar-nav" aria-label={t('Main')}>
            {places.map((p) => (
              <Link key={p.href} href={p.href} aria-current={isHere(p, pathname) ? 'page' : undefined}>
                {p.label}
              </Link>
            ))}
          </nav>
          <div className="bar-end">
            <GuideButton guides={GUIDES} />
            <Link href="/invitations" className="button small bar-join">
              <Icon name="key" /> {t('Join with a code')}
            </Link>
            <Link
              href="/notifications"
              className="bar-bell"
              aria-label={unread ? t('Notifications, {n} unread', { n: unread }) : t('Notifications')}
            >
              <Icon name="bell" />
              {unread > 0 && <span className="count-badge">{unread > 99 ? '99+' : unread}</span>}
            </Link>
            <AccountMenu canOrganize={canOrganize} />
          </div>
        </div>
      </header>
      <main id="main" className="content" tabIndex={-1}>
        <div className="content-inner">
          <ActingBanner />
          {children}
        </div>
      </main>
      <nav className="tabbar" aria-label={t('Main, phone')}>
        {tabs.map((p) => (
          <Link key={p.href} href={p.href} aria-current={isHere(p, pathname) ? 'page' : undefined}>
            <span className="tab-icon">
              <Icon name={p.icon} />
            </span>
            {p.label}
          </Link>
        ))}
      </nav>
      <ScreenGuide guides={GUIDES} />
    </div>
  );
}

/** Account, settings and sign-out. Escape or a click elsewhere closes it; focus returns to the button. */
function AccountMenu({ canOrganize }: { canOrganize: boolean }) {
  const me = useMe();
  const pathname = usePathname();
  const t = useT();
  const name = me.profile?.displayName ?? t('My account');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('.menu a')?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const signOut = async () => {
    try {
      await call('POST', '/auth/logout');
    } finally {
      window.location.assign('/login');
    }
  };

  const links: Place[] = [
    { href: '/profile', label: t('Profile and ID'), icon: 'user' },
    { href: '/payout-accounts', label: t('Payout accounts'), icon: 'bank' },
    { href: '/helping', label: t('Help a relative'), icon: 'users' },
    { href: '/referrals', label: t('Invite friends'), icon: 'send' },
    { href: '/security', label: t('Devices and sign-ins'), icon: 'shield' },
    { href: '/disputes', label: t('Disputes'), icon: 'scale' },
    { href: '/subscription', label: t('Subscription'), icon: 'card' },
  ];
  /** Places the phone's tab bar has no room for. */
  const phone: Place[] = [
    ...(canOrganize ? [{ href: '/organizer', label: t('Organise'), icon: 'briefcase' as const }] : []),
    { href: '/discover', label: t('Discover'), icon: 'compass', also: ['/videos'] },
  ];
  const item = (p: Place, className?: string) => (
    <li key={p.href} className={className}>
      <Link href={p.href} aria-current={isHere(p, pathname) ? 'page' : undefined}>
        <Icon name={p.icon} />
        {p.label}
      </Link>
    </li>
  );

  return (
    <div className="account" ref={root}>
      <button
        ref={button}
        className="account-button"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={t('Account menu')}
        onClick={() => setOpen((o) => !o)}
      >
        <Avatar name={name} />
      </button>
      {open && (
        <div className="menu" id="account-menu">
          <div className="menu-who">
            <strong>{name}</strong>
            {me.phoneMasked && <span className="num">{me.phoneMasked}</span>}
          </div>
          <ul>
            {phone.map((p) => item(p, 'phone-only'))}
            {links.map((p) => item(p))}
          </ul>
          <ThemeSwitch />
          <LanguageSwitch />
          <button className="menu-out" onClick={signOut}>
            <Icon name="logout" /> {t('Sign out')}
          </button>
        </div>
      )}
    </div>
  );
}
