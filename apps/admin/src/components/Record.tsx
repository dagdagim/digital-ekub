'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import {
  ActionForm,
  Avatar,
  Fields,
  Icon,
  isMoney,
  Loading,
  Money,
  StatusBadge,
  useWords,
  Value,
} from '@digital-ekub/web-kit/ui';
import { allowed, detailOperations, fillPath, operation, type Operation } from '@/lib/operations';
import { layoutRecord } from '@/lib/record';
import type { Section } from '@/lib/sections';
import { Denied, ErrorBox, lastSegment, StaffAction, worksNow, type Row } from './common';
import { IdCheck } from './IdCheck';
import { ItemViews } from './ItemViews';
import { useMe } from './Providers';

/** One record: what it is, the facts that matter, and beside them only what can be done now. */
export function RecordView({ section, id }: { section: Section; id: string }) {
  const { permissions } = useMe();
  const op = operation(section.detail!);
  const param = op.pathParams[0] ?? 'id';
  const params = { [param]: id, id };
  const canRead = allowed(op, permissions);
  const [unmask, setUnmask] = useState(false);
  const hasUnmask = op.query.some((x) => x.name === 'unmask') && permissions.has('users:read_pii');

  const q = useQuery({
    queryKey: ['detail', op.path, id, unmask],
    enabled: canRead,
    queryFn: () => call<Row>('GET', fillPath(op.path, params), { query: unmask ? { unmask: true } : {} }),
    refetchInterval: (query) => {
      const p = section.pollWhile;
      const v = p && (query.state.data as Row | undefined)?.[p.field];
      return p && typeof v === 'string' && p.values.includes(v) ? 3000 : false;
    },
  });

  const { actions, views: allViews } = detailOperations(op.path);
  const order = section.actionOrder ?? [];
  const rank = (a: Operation) => {
    const i = order.indexOf(lastSegment(a));
    return i < 0 ? order.length : i;
  };
  const mine = actions.filter((a) => allowed(a, permissions));
  const offered = mine.filter((a) => worksNow(section, a, q.data)).sort((a, b) => rank(a) - rank(b));
  const extra = (section.extraActions ?? [])
    .map((x) => ({ ...x, operation: operation(x.op) }))
    .filter((x) => allowed(x.operation, permissions));
  const itemView = section.itemViews ? operation(section.itemViews.op) : null;
  const canViewItems = itemView !== null && allowed(itemView, permissions);
  // The buttons beside each photo or file replace the generic lookup for the same operation.
  const views = allViews.filter((v) => allowed(v, permissions) && v.path !== itemView?.path);
  const items = section.itemViews && q.data ? q.data[section.itemViews.field] : undefined;

  const back = (
    <Link href={`/${section.key}`} className="back-link">
      <Icon name="arrowLeft" />
      {section.title}
    </Link>
  );
  if (!canRead)
    return (
      <>
        <header className="page-head">{back}</header>
        <Denied op={op} />
      </>
    );
  const r = q.data;
  const heading = (r && section.heading?.(r)) || null;
  const hero = r && section.hero ? r[section.hero] : null;
  return (
    <>
      <header className="page-head record-head">
        {back}
        <div className="record-title">
          {section.key === 'users' && heading && (
            <Avatar name={/^\p{L}/u.test(heading) ? heading : '?'} size="lg" />
          )}
          <div>
            <h1>{heading ?? (r ? section.title : ' ')}</h1>
            <div className="meta">
              {typeof r?.status === 'string' && <StatusBadge value={r.status} />}
              <CopyId id={id} />
            </div>
          </div>
          {isMoney(hero) && (
            <div className="record-hero">
              <Money value={hero} size="xl" />
            </div>
          )}
        </div>
      </header>
      <div className="detail">
        <div className="detail-main">
          {q.isPending && (
            <div className="panel todo-loading">
              <Loading lines={8} />
            </div>
          )}
          {q.isError && <ErrorBox error={q.error} />}
          {r &&
            (section.key === 'kyc' ? (
              <IdCheck record={r} viewOp={canViewItems ? itemView : null} params={params} />
            ) : (
              <>
                <RecordBody
                  section={section}
                  record={r}
                  aside={
                    hasUnmask && (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={unmask}
                          onChange={(e) => setUnmask(e.target.checked)}
                        />
                        <span>Show the full phone and birth date (this is recorded)</span>
                      </label>
                    )
                  }
                />
                {canViewItems && section.itemViews && Array.isArray(items) && items.length > 0 && (
                  <ItemViews op={itemView} spec={section.itemViews} items={items as Row[]} params={params} />
                )}
              </>
            ))}
        </div>
        <aside className="detail-actions" aria-label="What you can do">
          <h2>What you can do</h2>
          {r && offered.length === 0 && (
            <p className="muted">
              {mine.length > 0 ? 'Nothing is needed here now.' : 'Your role can only look at this.'}
            </p>
          )}
          {r &&
            offered.map((a) => (
              <StaffAction key={`${a.method} ${a.path}`} op={a} params={params} initial={r} />
            ))}
          {r && extra.length > 0 && (
            <details className="more-actions">
              <summary>More</summary>
              {extra.map((x) => (
                <StaffAction key={x.op} op={x.operation} params={x.sameId ? { id } : {}} />
              ))}
            </details>
          )}
          {r && views.length > 0 && (
            <details className="more-actions">
              <summary>Technical records</summary>
              {views.map((v) => (
                <ActionForm key={v.path} op={v} params={params} doneText="Found." />
              ))}
            </details>
          )}
        </aside>
      </div>
    </>
  );
}

function RecordBody({ section, record, aside }: { section: Section; record: Row; aside?: React.ReactNode }) {
  const { label } = useWords();
  const { facts, links, parts, technical } = layoutRecord(section, record);
  return (
    <>
      <section className="panel" aria-label="Main facts">
        <div className="panel-body">
          <Fields data={facts} />
          {links.length > 0 && (
            <div className="related">
              {links.map(({ field, href }) => (
                <Link key={field} href={href} className="button small">
                  {label(field)} <Icon name="chevronRight" />
                </Link>
              ))}
            </div>
          )}
          {aside}
        </div>
      </section>
      {parts.map(([name, value]) => (
        <section className="panel" key={name} aria-label={label(name)}>
          <div className="panel-head">
            <h2>
              {label(name)}
              {Array.isArray(value) && <span className="count">{value.length}</span>}
            </h2>
          </div>
          <div className="panel-body">
            <Value name={name} value={value} />
          </div>
        </section>
      ))}
      {Object.keys(technical).length > 0 && (
        <details className="technical">
          <summary>Technical details</summary>
          <Fields data={technical} />
        </details>
      )}
    </>
  );
}

/** Copies the record's ID, for a colleague or for a form that asks for it. */
function CopyId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="copy-id"
      title={id}
      onClick={() => {
        void navigator.clipboard.writeText(id).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
    >
      <Icon name={copied ? 'check' : 'copy'} />
      <span aria-live="polite">{copied ? 'Copied' : 'Copy ID'}</span>
    </button>
  );
}
