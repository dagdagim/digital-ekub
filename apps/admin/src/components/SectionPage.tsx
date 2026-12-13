'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { section } from '@/lib/sections';
import { DetailView, ListView, LookupView, QueryView } from './Views';

export function SectionPage({ sectionKey, id }: { sectionKey: string; id?: string }) {
  const s = section(sectionKey)!;
  return (
    <>
      <header className="page-head">
        <h1>
          {id ? (
            <>
              <Link href={`/${s.key}`}>{s.title}</Link> <span className="muted">/</span>{' '}
              <span className="mono">{id}</span>
            </>
          ) : (
            s.title
          )}
        </h1>
        {!id && s.description && <p className="muted">{s.description}</p>}
      </header>
      <Suspense fallback={<p className="muted">Loading…</p>}>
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
