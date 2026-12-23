'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Wordmark } from './Brand';
import { Icon, type IconName } from './Icon';
import { Avatar } from './kit';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** A number to show next to the item (unread, waiting). */
  badge?: number;
  /** Active only on this exact path (the home page). */
  exact?: boolean;
}

export interface NavGroup {
  title?: string;
  items: NavItem[];
  /** Kept behind one "more" button, which opens by itself on a page inside it. */
  fold?: boolean;
}

function matches(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** The most specific item for the path: /ekubs/new marks "Create", not "My Ekubs". */
function activeHref(groups: NavGroup[], pathname: string): string | null {
  let best: string | null = null;
  for (const g of groups)
    for (const item of g.items)
      if (matches(item, pathname) && (!best || item.href.length > best.length)) best = item.href;
  return best;
}

/**
 * The frame of both web apps: a navigation rail on wide screens, a top bar and a drawer below
 * 960px. The drawer is a modal region: Escape or the scrim closes it, focus returns to the menu
 * button, and it closes on navigation.
 */
export function AppShell({
  groups,
  user,
  onSignOut,
  tag,
  topbar,
  foldLabel = 'More',
  railExtra,
  children,
}: {
  groups: NavGroup[];
  user: { name: string; detail?: string };
  onSignOut: () => void;
  /** Small label next to the wordmark (the staff portal). */
  tag?: string;
  /** Extra controls in the small-screen top bar (e.g. notifications). */
  topbar?: ReactNode;
  /** The button that opens the folded groups. */
  foldLabel?: string;
  /** Shown above the user block in the rail (and the drawer on phones). */
  railExtra?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const current = activeHref(groups, pathname);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLElement>(null);

  // Close on navigation.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    rail.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const folded = groups.filter((g) => g.fold);
  const inFold = folded.some((g) => g.items.some((i) => i.href === current));
  const [unfoldedByHand, setUnfolded] = useState<boolean | null>(null);
  const unfolded = unfoldedByHand ?? inFold;

  const group = (g: NavGroup, i: number) => (
    <div key={g.title ?? i} className="nav-group">
      {g.title && <h2>{g.title}</h2>}
      {g.items.map((item) => {
        const active = item.href === current;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`nav-link ${active ? 'active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="count-badge">
                {item.badge > 99 ? '99+' : item.badge}
                <span className="sr-only"> waiting</span>
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="topbar">
        <Wordmark tag={tag} />
        <div className="topbar-actions">
          {topbar}
          <button
            ref={menuButton}
            aria-expanded={open}
            aria-controls="app-rail"
            aria-label="Menu"
            onClick={() => setOpen((o) => !o)}
          >
            <Icon name="menu" />
          </button>
        </div>
      </header>
      {open && (
        <button
          className="drawer-scrim open"
          aria-label="Close menu"
          tabIndex={-1}
          onClick={() => {
            setOpen(false);
            menuButton.current?.focus();
          }}
        />
      )}
      <nav ref={rail} id="app-rail" className={`rail ${open ? 'open' : ''}`} aria-label="Main">
        <div className="rail-brand">
          <Wordmark tag={tag} />
        </div>
        <div className="rail-nav">
          {groups.filter((g) => !g.fold).map(group)}
          {folded.length > 0 && (
            <div className="nav-fold">
              <button
                type="button"
                className="nav-link"
                aria-expanded={unfolded}
                aria-controls="nav-folded"
                onClick={() => setUnfolded(!unfolded)}
              >
                <Icon name="sliders" />
                <span>{foldLabel}</span>
                <Icon name={unfolded ? 'minus' : 'plus'} className="nav-fold-mark" />
              </button>
              {unfolded && (
                <div id="nav-folded" className="nav-folded">
                  {folded.map(group)}
                </div>
              )}
            </div>
          )}
        </div>
        {railExtra}
        <div className="rail-foot">
          <Avatar name={user.name} />
          <div className="rail-user">
            <strong>{user.name}</strong>
            {user.detail && <span>{user.detail}</span>}
          </div>
          <button onClick={onSignOut} aria-label="Sign out" title="Sign out">
            <Icon name="logout" />
          </button>
        </div>
      </nav>
      <main id="main" className="content" tabIndex={-1}>
        <div className="content-inner">{children}</div>
      </main>
    </div>
  );
}
