'use client';

import type { ReactNode } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import {
  AppShell,
  GuideButton,
  ScreenGuide,
  ThemeSwitch,
  WordsProvider,
  type NavGroup,
} from '@digital-ekub/web-kit/ui';
import { GUIDES } from '@/lib/guides';
import { allowed, operation } from '@/lib/operations';
import { SECTIONS, type Section, type SectionGroup } from '@/lib/sections';
import { CODES, LABELS } from '@/lib/words';
import { useQueues } from './common';
import { useMe } from './Providers';

const MORE: SectionGroup[] = ['Safety', 'Bookkeeping', 'System'];

function visible(s: Section, permissions: ReadonlySet<string>): boolean {
  const key = s.read ?? s.detail ?? s.pageActions?.[0];
  return key ? allowed(operation(key), permissions) : false;
}

/** The daily work is always in the menu, with how much waits; the rest opens with "More tools". */
export function Shell({ children }: { children: ReactNode }) {
  const { me, permissions } = useMe();
  const queues = useQueues();
  const signOut = async () => {
    try {
      await call('POST', '/auth/logout');
    } catch {
      // The BFF clears the cookies even when the API session is already gone.
    }
    window.location.assign('/login');
  };
  const items = (group: SectionGroup) =>
    SECTIONS.filter((s) => s.group === group && visible(s, permissions)).map((s) => ({
      href: `/${s.key}`,
      label: s.title,
      icon: s.icon,
      badge: queues.filter((q) => q.section === s.key).reduce((n, q) => n + q.count, 0),
    }));
  const groups: NavGroup[] = [
    { items: [{ href: '/', label: 'Home', icon: 'home', exact: true }, ...items('Main')] },
    ...MORE.map((title) => ({ title, items: items(title), fold: true })).filter((g) => g.items.length > 0),
  ];
  const roles = me?.roles.map((r) => CODES[r] ?? sentence(r)).join(', ');
  return (
    <WordsProvider value={{ codes: CODES, labels: LABELS }}>
      <AppShell
        groups={groups}
        tag="Staff"
        foldLabel="More tools"
        topbar={<GuideButton guides={GUIDES} />}
        railExtra={
          <div className="rail-extra">
            <GuideButton guides={GUIDES} label="Show me this page" />
            <ThemeSwitch />
          </div>
        }
        user={{ name: me?.email ?? 'Staff', detail: roles || 'No role yet' }}
        onSignOut={signOut}
      >
        {children}
      </AppShell>
      <ScreenGuide guides={GUIDES} />
    </WordsProvider>
  );
}

const sentence = (code: string) => {
  const t = code.replace(/_/g, ' ').toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
