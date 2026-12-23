'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { Icon, Loading, Value } from '@digital-ekub/web-kit/ui';
import { allowed, operation } from '@/lib/operations';
import type { Section } from '@/lib/sections';
import { Denied, ErrorBox } from './common';
import { FilterBar, PageActions, toApiQuery } from './List';
import { useMe } from './Providers';

/** A page with one answer rather than a list: the trial balance, the background work. */
export function QueryView({ section }: { section: Section }) {
  const { permissions } = useMe();
  const op = operation(section.read!);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = toApiQuery(op, filters);
  const q = useQuery({
    queryKey: ['query', op.path, query],
    enabled: allowed(op, permissions),
    queryFn: () => call('GET', op.path, { query }),
  });
  if (!allowed(op, permissions)) return <Denied op={op} />;
  return (
    <>
      <PageActions keys={section.pageActions} />
      <FilterBar section={section} op={op} value={filters} onChange={setFilters} />
      {q.isPending && <Loading lines={6} />}
      {q.isError && <ErrorBox error={q.error} />}
      {q.data !== undefined && (
        <div className="panel">
          <div className="panel-body">
            <Value value={q.data} />
          </div>
        </div>
      )}
      <button onClick={() => q.refetch()} disabled={q.isFetching}>
        <Icon name="refresh" /> {q.isFetching ? 'Looking…' : 'Look again'}
      </button>
    </>
  );
}

/** A page that opens one record by its ID. */
export function LookupView({ section }: { section: Section }) {
  const router = useRouter();
  const [id, setId] = useState('');
  return (
    <>
      <PageActions keys={section.pageActions} />
      <form
        className="find"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (id.trim()) router.push(`/${section.key}/${encodeURIComponent(id.trim())}`);
        }}
      >
        <Icon name="search" />
        <input
          type="search"
          aria-label="ID of the record"
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder={section.key === 'reports' ? 'ID of a report you made' : 'Paste its ID'}
        />
        <button type="submit">Open</button>
      </form>
    </>
  );
}
