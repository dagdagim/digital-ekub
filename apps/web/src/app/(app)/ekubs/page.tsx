'use client';

import Link from 'next/link';
import { useState } from 'react';
import { EkubCard } from '@/components/ekub';
import { Async, Icon, PageHead, Segmented } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';
import { useT } from '@/i18n/I18n';

type Role = 'ORGANIZER' | 'GROUP_ADMIN' | 'MEMBER';

export default function Ekubs() {
  const me = useMe();
  const t = useT();
  const [role, setRole] = useState<Role | ''>('');
  const q = useApi('/api/v1/ekubs', { query: { limit: 50, role: role || undefined } });
  return (
    <>
      <PageHead
        title={t('My Ekubs')}
        actions={
          me.capabilities.canOrganize ? (
            <Link href="/ekubs/new" className="button primary">
              <Icon name="plus" /> {t('Create an Ekub')}
            </Link>
          ) : (
            <Link href="/invitations" className="button">
              <Icon name="key" /> {t('Join with a code')}
            </Link>
          )
        }
      />
      <div className="toolbar">
        <Segmented
          label={t('Show')}
          value={role}
          onChange={setRole}
          options={[
            { key: '', label: t('All') },
            { key: 'MEMBER', label: t('Member') },
            { key: 'ORGANIZER', label: t('Organising') },
          ]}
        />
      </div>
      <Async
        q={q}
        lines={4}
        empty={(d) => d.data.length === 0}
        emptyState={{
          icon: 'circle',
          title: role ? t('No Ekubs in this view') : t('You are not in an Ekub yet'),
          body: role
            ? t('Try another filter.')
            : t('Join with an invitation code from an organizer, or browse public Ekubs.'),
          action: !role && (
            <Link href="/invitations" className="button primary small">
              {t('Join with a code')}
            </Link>
          ),
        }}
      >
        {(d) => (
          <div className="ekub-cards">
            {d.data.map((g) => (
              <EkubCard key={g.id} g={g} />
            ))}
          </div>
        )}
      </Async>
    </>
  );
}
