'use client';

import { Action, Async, Card, PageHead, Value } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';
import { VerificationForm } from '@/components/VerificationForm';

export default function Profile() {
  const me = useMe();
  const verification = useApi('/api/v1/users/me/verification');
  const prefs = useApi('/api/v1/users/me/notification-preferences');
  return (
    <>
      <PageHead title="Profile & verification" />
      <div className="grid-2">
        <Card title="Me">
          <Value
            value={{
              phone: me.phoneMasked,
              status: me.status,
              kycLevel: me.kycLevel,
              language: me.preferredLocale,
              profile: me.profile,
              roles: me.roles,
              canOrganize: me.capabilities.canOrganize,
            }}
          />
          <div className="page-actions">
            <Action opKey="PATCH /api/v1/users/me" label="Edit profile" initial={me} />
            <Action opKey="POST /api/v1/users/me/phone-change" label="Change phone number" />
          </div>
        </Card>
        <Card title="Verification (KYC)">
          <Async q={verification}>{(v) => <Value value={v} />}</Async>
          <p className="muted">Add your full name and date of birth (Edit profile) before you submit.</p>
          <VerificationForm onDone={() => void verification.refetch()} />
        </Card>
      </div>
      <Card title="Notification preferences">
        <Async q={prefs}>{(p) => <Value value={p.data} />}</Async>
        <Action opKey="PUT /api/v1/users/me/notification-preferences" label="Change preferences" />
      </Card>
      <Card title="Delete my account">
        <p className="muted">
          Your data is kept as long as the law requires for financial records; everything else is removed.
          {me.deletionScheduledFor && (
            <>
              {' '}
              Deletion is scheduled for <Value value={me.deletionScheduledFor} />.
            </>
          )}
        </p>
        <div className="page-actions">
          {me.deletionScheduledFor ? (
            <Action opKey="DELETE /api/v1/users/me/deletion-request" label="Keep my account" />
          ) : (
            <Action opKey="POST /api/v1/users/me/deletion-request" label="Request deletion" />
          )}
        </div>
      </Card>
    </>
  );
}
