'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ActionForm,
  cellClass,
  Icon,
  PageHeader,
  Panel,
  QueryState,
  Scalar,
  Value,
  type EmptyProps,
} from '@digital-ekub/web-kit/ui';
import { labelOf, type FormCopy } from '@digital-ekub/web-kit/forms';
import { FORM_COPY } from '@/lib/form-copy';
import { op } from '@/lib/operations';
import { useT } from '@/i18n/I18n';

export {
  Avatar,
  EmptyState,
  Icon,
  Loading,
  Money,
  Notice,
  Segmented,
  Stat,
  Stats,
  StatusBadge,
  TabPanel,
  Tabs,
} from '@digital-ekub/web-kit/ui';

/** The page title block (shared design: packages/web-kit). */
export const PageHead = PageHeader;

/** A titled section of a page. */
export function Card({
  title,
  children,
  actions,
  description,
  className,
  id,
}: {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  description?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <Panel title={title} actions={actions} description={description} className={className} id={id}>
      {children}
    </Panel>
  );
}

/** Loading, error and empty states for one query, then the content. */
export function Async<T>({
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
  return (
    <QueryState q={q} empty={empty} emptyState={emptyState} lines={lines}>
      {children}
    </QueryState>
  );
}

/** A table of records; `href` makes each row open a page. */
export function Rows<R extends object>({
  rows,
  columns,
  href,
}: {
  rows: R[];
  columns: Array<keyof R & string>;
  href?: (row: R) => string;
}) {
  const t = useT();
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} className={cellClass(rows.find((r) => r[c] != null)?.[c])}>
                {t(labelOf(c))}
              </th>
            ))}
            {href && (
              <th>
                <span className="sr-only">{t('Open')}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={String((r as { id?: unknown }).id ?? i)}>
              {columns.map((c) => (
                <td key={c} className={cellClass(r[c])}>
                  <Cell name={c} value={r[c]} />
                </td>
              ))}
              {href && (
                <td className="row-links">
                  <Link href={href(r)}>
                    Open <Icon name="chevronRight" />
                  </Link>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Small objects in a cell: `{ id, name }` shows the name. */
function Cell({ name, value }: { name: string; value: unknown }) {
  if (value && typeof value === 'object' && !Array.isArray(value) && 'name' in value) {
    return <span>{String((value as { name: unknown }).name)}</span>;
  }
  if (value && typeof value === 'object' && 'displayName' in value) {
    return <span>{String((value as { displayName: unknown }).displayName)}</span>;
  }
  return <Scalar name={name} value={value} />;
}

export { Value };

/** A form for one operation of the contract, by its registry key. */
export function Action({
  opKey,
  params,
  label,
  initial,
  prefill,
  collapsed = true,
  primary,
  onDone,
  doneText,
  showResult = false,
  given,
  copy,
  renderResult,
}: {
  opKey: string;
  params?: Record<string, string>;
  label?: string;
  initial?: Record<string, unknown>;
  prefill?: Record<string, string>;
  collapsed?: boolean;
  primary?: boolean;
  onDone?: (result: unknown) => void;
  doneText?: string;
  showResult?: boolean;
  given?: Record<string, unknown>;
  /** Wording for this one place, over the shared wording in lib/form-copy.ts. */
  copy?: FormCopy;
  renderResult?: (result: unknown) => ReactNode;
}) {
  return (
    <ActionForm
      op={op(opKey)}
      params={params}
      label={label}
      initial={initial}
      prefill={prefill}
      collapsed={collapsed}
      primary={primary}
      onDone={onDone}
      doneText={doneText}
      showResult={showResult}
      given={given}
      copy={copy ? mergeCopy(FORM_COPY[opKey], copy) : FORM_COPY[opKey]}
      renderResult={renderResult}
    />
  );
}

function mergeCopy(base: FormCopy | undefined, over: FormCopy): FormCopy {
  return { ...base, ...over, fields: { ...base?.fields, ...over.fields } };
}
