'use client';

import { Action, Async, Avatar, Card, Notice, PageHead, StatusBadge, Value } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';
import { VerificationForm } from '@/components/VerificationForm';
import { formatDue } from '@/components/ekub';
import { NotificationPrefs } from '@/components/NotificationPrefs';

const LEVEL_TEXT: Record<string, { title: string; body: string }> = {
  L0_PHONE: {
    title: 'Phone confirmed',
    body: 'Verify your ID to organise an Ekub or join groups that require it.',
  },
  L1_BASIC: { title: 'Basic verification', body: 'You can organise private Ekubs and join most groups.' },
  L2_VERIFIED: { title: 'Fully verified', body: 'You can join and organise every kind of Ekub.' },
};

export default function Profile() {
  const me = useMe();
  const verification = useApi('/api/v1/users/me/verification');
  const prefs = useApi('/api/v1/users/me/notification-preferences');
  const name = me.profile?.displayName ?? 'Your profile';
  return (
    <>
      <PageHead
        title={
          <span className="profile-head">
            <Avatar name={name} size="lg" />
            <span>{name}</span>
          </span>
        }
        meta={
          <>
            <span className="mono">{me.phoneMasked}</span>
            <StatusBadge value={me.kycLevel} />
            {me.capabilities.canOrganize && <span className="badge good">Can organise</span>}
          </>
        }
      />
      <div className="grid-2">
        <Card title="Personal details">
          <Value
            value={{
              profile: me.profile,
              language: me.preferredLocale === 'am' ? 'አማርኛ' : 'English',
              status: me.status,
            }}
          />
          <div className="page-actions profile-actions">
            <Action
              opKey="PATCH /api/v1/users/me"
              label="Edit profile"
              initial={me}
              doneText="Profile saved."
              showResult={false}
            />
            <Action opKey="POST /api/v1/users/me/phone-change" label="Change phone number" />
          </div>
        </Card>
        <Card title="Verification">
          <Async q={verification} lines={4}>
            {(v) => {
              const level = LEVEL_TEXT[v.currentLevel] ?? { title: v.currentLevel, body: '' };
              return (
                <>
                  <Notice tone={v.currentLevel === 'L0_PHONE' ? 'warn' : 'good'} title={level.title}>
                    {level.body}
                  </Notice>
                  {v.latest && (
                    <dl className="fields">
                      <div className="field">
                        <dt>Latest request</dt>
                        <dd>
                          <StatusBadge value={v.latest.status} /> for{' '}
                          {v.latest.targetLevel.replace(/_/g, ' ')}
                        </dd>
                      </div>
                      {v.latest.submittedAt && (
                        <div className="field">
                          <dt>Submitted</dt>
                          <dd>{formatDue(v.latest.submittedAt)}</dd>
                        </div>
                      )}
                      {v.latest.rejectionReason && (
                        <div className="field">
                          <dt>Reason</dt>
                          <dd>
                            <Value value={v.latest.rejectionReason} />
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                </>
              );
            }}
          </Async>
          <p className="hint kyc-hint">
            Add your full name and date of birth (Edit profile) before you submit.
          </p>
          <VerificationForm onDone={() => void verification.refetch()} />
        </Card>
      </div>
      <Card title="Notification preferences">
        <Async q={prefs}>{(p) => <NotificationPrefs prefs={p.data} />}</Async>
        <div className="page-actions profile-actions">
          <Action opKey="PUT /api/v1/users/me/notification-preferences" label="Change preferences" />
        </div>
      </Card>
      <Card title="Delete my account" className="danger-zone">
        <p className="muted">
          Your data is kept as long as the law requires for financial records; everything else is removed.
          {me.deletionScheduledFor && (
            <>
              {' '}
              Deletion is scheduled for <Value value={me.deletionScheduledFor} />.
            </>
          )}
        </p>
        <div className="page-actions profile-actions">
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
