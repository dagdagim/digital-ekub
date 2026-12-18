'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { allowed, operation } from '@/lib/operations';
import { SECTIONS, type Section } from '@/lib/sections';
import { useMe } from './Providers';

const GROUPS: Section['group'][] = ['People', 'Ekub', 'Money', 'Platform'];

function visible(s: Section, permissions: ReadonlySet<string>): boolean {
  const key = s.read ?? s.detail ?? s.pageActions?.[0];
  return key ? allowed(operation(key), permissions) : false;
}

export function Shell({ children }: { children: ReactNode }) {
  const { me, permissions } = useMe();
  const pathname = usePathname();
  const signOut = async () => {
    try {
      await call('POST', '/auth/logout');
    } catch {
      // The BFF clears the cookies even when the API session is already gone.
    }
    window.location.assign('/login');
  };
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <Link href="/" className="brand">
          Digital Ekub <span>admin</span>
        </Link>
        <Link href="/" className={pathname === '/' ? 'active' : ''}>
          Dashboard
        </Link>
        {GROUPS.map((g) => {
          const items = SECTIONS.filter((s) => s.group === g && visible(s, permissions));
          if (items.length === 0) return null;
          return (
            <div key={g} className="nav-group">
              <h2>{g}</h2>
              {items.map((s) => (
                <Link
                  key={s.key}
                  href={`/${s.key}`}
                  className={pathname === `/${s.key}` || pathname.startsWith(`/${s.key}/`) ? 'active' : ''}
                >
                  {s.title}
                </Link>
              ))}
            </div>
          );
        })}
        <div className="nav-foot">
          <span className="muted">{me?.email}</span>
          <button className="link" onClick={signOut}>
            Sign out
          </button>
        </div>
      </nav>
      <main className="content">{children}</main>
    </div>
  );
}
