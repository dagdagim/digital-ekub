'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { Icon, Loading } from '@digital-ekub/web-kit/ui';
import { section } from '@/lib/sections';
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
            <h1>{id ? <span className="mono record-id">{id}</span> : s.title}</h1>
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
