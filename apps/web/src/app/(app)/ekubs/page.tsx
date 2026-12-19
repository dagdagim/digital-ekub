'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EkubRow } from '@/components/ekub';
import { Async, Card, Icon, PageHead, Segmented } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';

type Role = 'ORGANIZER' | 'GROUP_ADMIN' | 'MEMBER';

export default function Ekubs() {
  const me = useMe();
  const [role, setRole] = useState<Role | ''>('');
  const q = useApi('/api/v1/ekubs', { query: { limit: 50, role: role || undefined } });
  return (
    <>
      <PageHead
        title="My Ekubs"
        sub="Every Ekub you belong to or organise."
        actions={
          me.capabilities.canOrganize ? (
            <Link href="/ekubs/new" className="button primary">
              <Icon name="plus" /> Create an Ekub
            </Link>
          ) : (
            <Link href="/invitations" className="button">
              <Icon name="key" /> Join with a code
            </Link>
          )
        }
      />
      <div className="toolbar">
        <Segmented
          label="Show"
          value={role}
          onChange={setRole}
          options={[
            { key: '', label: 'All' },
            { key: 'MEMBER', label: 'Member' },
            { key: 'ORGANIZER', label: 'Organising' },
          ]}
        />
        {q.data && (
          <span className="muted num">
            {q.data.data.length} Ekub{q.data.data.length === 1 ? '' : 's'}
          </span>
        )}
      </div>
      <Card>
        <Async
          q={q}
          lines={4}
          empty={(d) => d.data.length === 0}
          emptyState={{
            icon: 'circle',
            title: role ? 'No Ekubs in this view' : 'You are not in an Ekub yet',
            body: role
              ? 'Try another filter.'
              : 'Join with an invitation code from an organizer, or browse public Ekubs.',
            action: !role && (
              <Link href="/invitations" className="button primary small">
                Join with a code
              </Link>
            ),
          }}
        >
          {(d) => (
            <ul className="list">
              {d.data.map((g) => (
                <li key={g.id}>
                  <EkubRow g={g} />
                </li>
              ))}
            </ul>
          )}
        </Async>
      </Card>
    </>
  );
}
