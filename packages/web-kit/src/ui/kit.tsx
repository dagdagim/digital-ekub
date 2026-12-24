'use client';

import Link from 'next/link';
import { createContext, useContext, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { ApiError } from '../client/api';
import { humanizeCode, initials, moneyParts, tone as statusTone, toneOf as avatarTone } from './format';
import { labelOf } from './forms';
import { Icon, type IconName } from './Icon';

/* ------------------------------------------------------------------------------ display mode */

/**
 * How codes are shown. The customer app shows words ("Pending confirmation"); the staff portal
 * shows the API's codes (PENDING_CONFIRMATION), which staff search for and quote in tickets.
 */
export type CodeStyle = 'words' | 'codes';
const CodeStyleContext = createContext<CodeStyle>('codes');
export const CodeStyleProvider = CodeStyleContext.Provider;
export const useCodeStyle = () => useContext(CodeStyleContext);

export type Translate = (text: string, vars?: Record<string, string | number>) => string;

/** Fills `{name}` placeholders; the translation when an app gives none (the staff portal). */
export const fillText: Translate = (text, vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;

/**
 * An app's own words for the API's codes and field names; the rest is put in words by rule.
 * `t` translates the kit's own sentences and those words (the customer website's languages).
 */
export interface Words {
  codes?: Record<string, string>;
  labels?: Record<string, string>;
  t?: Translate;
}
const WordsContext = createContext<Words>({});
export const WordsProvider = WordsContext.Provider;
export function useWords() {
  const w = useContext(WordsContext);
  const t = w.t ?? fillText;
  return {
    code: (v: string) => t(w.codes?.[v] ?? humanizeCode(v)),
    label: (name: string) => t(w.labels?.[name] ?? labelOf(name)),
    t,
  };
}

/* ------------------------------------------------------------------------------ money & status */

/**
 * An amount, never through a float, read the way people say it: "10,000 birr". Staff always see
 * the santim; customers only when there are any.
 */
export function Money({
  value,
  size,
  className,
}: {
  value: { amount: string; currency: string } | null | undefined;
  size?: 'lg' | 'xl';
  className?: string;
}) {
  const words = useCodeStyle() === 'words';
  if (!value) return <span className="muted">—</span>;
  const { neg, whole, frac } = moneyParts(value.amount);
  const currency = value.currency === 'ETB' ? 'birr' : value.currency;
  return (
    <span className={`money ${size ?? ''} ${neg ? 'neg' : ''} ${className ?? ''}`}>
      {neg && '−'}
      {whole}
      {!(words && /^0+$/.test(frac)) && <span className="frac">.{frac}</span>}{' '}
      <span className="cur">{currency}</span>
    </span>
  );
}

/** A status in words and its colour. Staff also get the code itself on hover, as the API writes it. */
export function StatusBadge({ value }: { value: string }) {
  const codes = useCodeStyle() === 'codes';
  const { code } = useWords();
  return (
    <span className={`badge dot ${statusTone(value) ?? ''}`} title={codes ? value : undefined}>
      {code(value)}
    </span>
  );
}

/** A code in words; staff see the code itself on hover. */
export function CodeText({ value }: { value: string }) {
  const { code } = useWords();
  return useCodeStyle() === 'codes' ? <span title={value}>{code(value)}</span> : <>{code(value)}</>;
}

export function Avatar({ name, size }: { name: string; size?: 'lg' }) {
  return (
    <span className={`avatar t${avatarTone(name)} ${size ?? ''}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/* ------------------------------------------------------------------------------ page structure */

export function PageHeader({
  title,
  sub,
  back,
  eyebrow,
  meta,
  actions,
}: {
  title: ReactNode;
  sub?: ReactNode;
  back?: { href: string; label: string };
  eyebrow?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      {back && (
        <Link href={back.href} className="back-link">
          <Icon name="arrowLeft" />
          {back.label}
        </Link>
      )}
      <div className="page-head-row">
        <div className="page-head-title">
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h1>{title}</h1>
          {meta && <div className="meta">{meta}</div>}
          {sub && <p className="sub">{sub}</p>}
        </div>
        {actions && <div className="row">{actions}</div>}
      </div>
    </header>
  );
}

/** A titled section of a page. */
export function Panel({
  title,
  actions,
  count,
  description,
  children,
  className,
  id,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  count?: number;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const headingId = useId();
  return (
    <section className={`panel ${className ?? ''}`} aria-labelledby={title ? headingId : undefined} id={id}>
      {(title || actions) && (
        <div className="panel-head">
          {title && (
            <h2 id={headingId}>
              {title}
              {count !== undefined && count > 0 && <span className="count">{count}</span>}
            </h2>
          )}
          {actions && <div className="row">{actions}</div>}
        </div>
      )}
      <div className="panel-body">
        {description && <p className="panel-desc">{description}</p>}
        {children}
      </div>
    </section>
  );
}

/** Key figures in one strip. */
export function Stats({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="stats" role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function Stat({
  label,
  value,
  note,
  tone,
  href,
  icon,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  tone?: 'warn' | 'bad' | 'accent';
  href?: string;
  icon?: IconName;
}) {
  const body = (
    <>
      <span className="stat-label">
        {icon && <Icon name={icon} />}
        {label}
      </span>
      <span className="stat-value">{value}</span>
      {note && <span className="stat-note">{note}</span>}
    </>
  );
  return href ? (
    <Link href={href} className={`stat ${tone ?? ''}`}>
      {body}
    </Link>
  ) : (
    <div className={`stat ${tone ?? ''}`}>{body}</div>
  );
}

/* ------------------------------------------------------------------------------ states */

export function Notice({
  tone = 'info',
  title,
  children,
  role,
}: {
  tone?: 'info' | 'good' | 'warn' | 'bad' | 'plain';
  title?: ReactNode;
  children?: ReactNode;
  role?: 'alert' | 'status';
}) {
  const icon: IconName =
    tone === 'good' ? 'checkCircle' : tone === 'bad' || tone === 'warn' ? 'alert' : 'info';
  return (
    <div className={`notice ${tone}`} role={role}>
      <Icon name={icon} />
      <div>
        {title && <strong className="notice-title">{title}</strong>}
        {children}
      </div>
    </div>
  );
}

export interface EmptyProps {
  title: ReactNode;
  body?: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  tone?: 'good';
  compact?: boolean;
}

export function EmptyState({ title, body, icon = 'inbox', action, tone, compact }: EmptyProps) {
  return (
    <div className={`empty ${compact ? 'compact' : ''}`}>
      <span className={`empty-icon ${tone ?? ''}`}>
        <Icon name={icon} />
      </span>
      <div>
        <p className="empty-title">{title}</p>
        {body && <p className="empty-body">{body}</p>}
        {action}
      </div>
    </div>
  );
}

/** Placeholder lines while data loads. */
export function Loading({ lines = 3, label }: { lines?: number; label?: string }) {
  const { t } = useWords();
  return (
    <div className="skeleton" role="status" aria-live="polite">
      <span className="sr-only">{label ?? t('Loading…')}</span>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} aria-hidden="true" />
      ))}
    </div>
  );
}

export function problemText(err: unknown): string {
  if (err instanceof ApiError) {
    const p = err.problem;
    if (p.status === 0 || p.code === 'UPSTREAM_UNAVAILABLE')
      return 'Digital Ekub is not reachable. Check your connection and try again.';
    return p.detail ?? p.title ?? 'Something went wrong.';
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => unknown }) {
  const { t } = useWords();
  return (
    <div className="notice bad" role="alert">
      <Icon name="alert" />
      <div>
        <strong className="notice-title">{t('We could not load this')}</strong>
        {t(problemText(error))}{' '}
        {onRetry && (
          <button className="link" onClick={() => onRetry()}>
            {t('Try again')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Loading, error and empty states for one query, then the content. */
export function QueryState<T>({
  q,
  empty,
  emptyState,
  lines,
  children,
}: {
  q: { isPending: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  empty?: (data: T) => boolean;
  emptyState?: EmptyProps;
  lines?: number;
  children: (data: T) => ReactNode;
}) {
  if (q.isPending) return <Loading lines={lines} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const data = q.data as T;
  if (empty?.(data))
    return <EmptyState compact {...(emptyState ?? { title: <NothingYet />, icon: 'inbox' })} />;
  return <>{children(data)}</>;
}

function NothingYet() {
  return <>{useWords().t('Nothing here yet')}</>;
}

/* ------------------------------------------------------------------------------ tabs */

export interface TabItem<K extends string> {
  key: K;
  label: ReactNode;
  count?: number;
}

/**
 * Tabs with the keyboard model of WAI-ARIA: arrow keys move between tabs, Home/End jump. Render
 * the active panel with <TabPanel>.
 */
export function Tabs<K extends string>({
  items,
  value,
  onChange,
  label,
  idBase,
}: {
  items: TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  label: string;
  idBase: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const last = items.length - 1;
    const next =
      e.key === 'ArrowRight'
        ? i === last
          ? 0
          : i + 1
        : e.key === 'ArrowLeft'
          ? i === 0
            ? last
            : i - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    onChange(items[next]!.key);
    refs.current[next]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map((t, i) => (
        <button
          key={t.key}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="tab"
          id={`${idBase}-tab-${t.key}`}
          aria-controls={`${idBase}-panel-${t.key}`}
          aria-selected={t.key === value}
          tabIndex={t.key === value ? 0 : -1}
          onClick={() => onChange(t.key)}
          onKeyDown={(e) => onKey(e, i)}
        >
          {t.label}
          {t.count !== undefined && t.count > 0 && <span className="muted num"> {t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ idBase, tab, children }: { idBase: string; tab: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`${idBase}-panel-${tab}`} aria-labelledby={`${idBase}-tab-${tab}`}>
      {children}
    </div>
  );
}

/** A small choice between views (filters), as toggle buttons. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ key: K; label: ReactNode }>;
  value: K;
  onChange: (key: K) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={o.key === value} onClick={() => onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
