'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { call } from '@digital-ekub/web-kit/client';
import { Suspense } from 'react';
import { Icon, Loading } from '@digital-ekub/web-kit/ui';
import { allowed, fillPath, operation } from '@/lib/operations';
import { section, type Section } from '@/lib/sections';
import { useMe } from './Providers';
import { DetailView, ListView, LookupView, QueryView } from './Views';

export function SectionPage({ sectionKey, id }: { sectionKey: string; id?: string }) {
  const s = section(sectionKey)!;
  return (
    <>
      <header className="page-head">
        {id && (
          <nav aria-label="Breadcrumb" className="crumbs">
            <Link href={`/${s.key}`} className="back-link">
              <Icon name="arrowLeft" />
              {s.title}
            </Link>
          </nav>
        )}
        <div className="page-head-row">
          <div className="page-head-title">
            <span className="eyebrow">{s.group}</span>
            {id ? <RecordTitle section={s} id={id} /> : <h1>{s.title}</h1>}
            {!id && s.description && <p className="sub">{s.description}</p>}
          </div>
        </div>
      </header>
      <Suspense fallback={<Loading />}>
        {id ? (
          <DetailView section={s} id={id} />
        ) : s.kind === 'list' ? (
          <ListView section={s} />
        ) : s.kind === 'query' ? (
          <QueryView section={s} />
        ) : (
          <LookupView section={s} />
        )}
      </Suspense>
    </>
  );
}

/**
 * A record's title: readable when the section says how (KYC: "L1 basic · Abebe Kebede"), with
 * the id beneath; otherwise the id. Shares the detail query, so it costs no extra request.
 */
function RecordTitle({ section: s, id }: { section: Section; id: string }) {
  const { permissions } = useMe();
  const op = operation(s.detail!);
  const param = op.pathParams[0] ?? 'id';
  const q = useQuery({
    queryKey: ['detail', op.path, id, false],
    enabled: Boolean(s.heading) && allowed(op, permissions),
    queryFn: () => call<Record<string, unknown>>('GET', fillPath(op.path, { [param]: id }), { query: {} }),
  });
  const title = s.heading && q.data ? s.heading(q.data) : null;
  if (!title) {
    return (
      <h1>
        <span className="mono record-id">{id}</span>
      </h1>
    );
  }
  return (
    <>
      <h1>{title}</h1>
      <p className="sub mono record-sub">{id}</p>
    </>
  );
}
