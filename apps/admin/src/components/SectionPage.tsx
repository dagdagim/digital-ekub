'use client';

import { Suspense } from 'react';
import { Loading, PageHeader, WordsProvider } from '@digital-ekub/web-kit/ui';
import { section } from '@/lib/sections';
import { CODES, LABELS } from '@/lib/words';
import { ListView } from './List';
import { LookupView, QueryView } from './Pages';
import { RecordView } from './Record';

export function SectionPage({ sectionKey, id }: { sectionKey: string; id?: string }) {
  const s = section(sectionKey)!;
  const words = { codes: { ...CODES, ...s.codes }, labels: LABELS };
  return (
    <WordsProvider value={words}>
      <Suspense fallback={<Loading />}>
        {id ? (
          <RecordView key={id} section={s} id={id} />
        ) : (
          <>
            <PageHeader title={s.title} sub={s.description} />
            {s.kind === 'list' ? (
              <ListView section={s} />
            ) : s.kind === 'query' ? (
              <QueryView section={s} />
            ) : (
              <LookupView section={s} />
            )}
          </>
        )}
      </Suspense>
    </WordsProvider>
  );
}
