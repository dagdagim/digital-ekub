'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Async, PageHead, Rows } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';

type Role = 'ORGANIZER' | 'GROUP_ADMIN' | 'MEMBER';

export default function Ekubs() {
  const me = useMe();
  const [role, setRole] = useState<Role | ''>('');
  const q = useApi('/api/v1/ekubs', { query: { limit: 50, role: role || undefined } });
  return (
    <>
      <PageHead title="My Ekubs" />
      <div className="row">
        <label className="check">
          <span>Show</span>
          <select value={role} onChange={(e) => setRole(e.target.value as Role | '')}>
            <option value="">all</option>
            <option value="MEMBER">where I am a member</option>
            <option value="ORGANIZER">where I organise</option>
          </select>
        </label>
        {me.capabilities.canOrganize && <Link href="/ekubs/new">Create an Ekub</Link>}
      </div>
      <Async q={q} empty={(d) => d.data.length === 0}>
        {(d) => (
          <Rows
            rows={d.data}
            columns={[
              'name',
              'referenceCode',
              'status',
              'contribution',
              'frequency',
              'memberCount',
              'startDate',
            ]}
            href={(r) => `/ekubs/${r.id}`}
          />
        )}
      </Async>
    </>
  );
}
