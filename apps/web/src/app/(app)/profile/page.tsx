'use client';

import { useState } from 'react';
import { Action, Async, Avatar, Card, Notice, PageHead, StatusBadge, Value } from '@/components/ui';
import { useMe } from '@/components/Providers';
import { useApi } from '@/lib/api';
import { VerificationForm } from '@/components/VerificationForm';
import { formatDay, formatDue } from '@/components/ekub';
import { NotificationPrefs } from '@/components/NotificationPrefs';
import { SavingsCertificates } from '@/components/SavingsCertificates';
import { TrustBadge } from '@/components/turns';
import { trustRecord } from '@/lib/turns';

const LEVEL_TEXT: Record<string, { title: string; body: string }> = {
  L0_PHONE: {
    title: 'Your ID is not checked yet',
    body: 'Most Ekubs ask for it, and you need it to organise one.',
  },
  L1_BASIC: { title: 'Your ID is checked', body: 'You can organise private Ekubs and join most groups.' },
  L2_VERIFIED: { title: 'Fully verified', body: 'You can join and organise every kind of Ekub.' },
};
const PROFILE_FIELDS = ['givenName', 'fatherName', 'grandfatherName', 'displayName', 'dateOfBirth'] as const;

export default function Profile() {
  const me = useMe();
  const verification = useApi('/api/v1/users/me/verification');
  const prefs = useApi('/api/v1/users/me/notification-preferences');
  const latest = verification.data?.latest;
  const waiting = Boolean(latest && ['SUBMITTED', 'IN_REVIEW'].includes(latest.status));
  const level = verification.data?.currentLevel ?? me.kycLevel;
  const form = <VerificationForm onDone={() => void verification.refetch()} />;
  const p = me.profile;
  const name = p?.displayName ?? 'Your profile';
  const fullName = [p?.givenName, p?.fatherName, p?.grandfatherName].filter(Boolean).join(' ');
  const address = Object.values((p?.address ?? {}) as Record<string, string | null>)
    .filter(Boolean)
    .join(', ');
  const ready = Boolean(p?.givenName && p.fatherName && p.dateOfBirth);
  return (
    <>
      <PageHead
        title={
          <span className="profile-head">
            <Avatar name={name} size="lg" />
            <span>{name}</span>
          </span>
        }
      />
      <div className="grid-2">
        <div>
          <Card id="about" title="About you">
            <dl className="fields plain">
              <Line name="Full name">{fullName || <Missing />}</Line>
              <Line name="Born">{p?.dateOfBirth ? formatDay(p.dateOfBirth) : <Missing />}</Line>
              <Line name="Phone">
                <span className="num">{me.phoneMasked}</span>
              </Line>
              {address && <Line name="Address">{address}</Line>}
              <Line name="Paying record">
                <TrustBadge trust={me.trust} /> <span className="muted">{trustRecord(me.trust)}</span>
              </Line>
              <Line name="Messages in">{me.preferredLocale === 'am' ? 'አማርኛ' : 'English'}</Line>
            </dl>
            <div className="page-actions profile-actions">
              <Action
                opKey="PATCH /api/v1/users/me"
                label="Edit profile"
                initial={{ ...p, preferredLocale: me.preferredLocale, etag: me.etag }}
                prefill={Object.fromEntries([...PROFILE_FIELDS, 'preferredLocale'].map((f) => [f, f]))}
                doneText="Profile saved."
              />
              <PhoneChange />
            </div>
          </Card>
          <Card id="messages" title="Messages">
            <Async q={prefs}>{(d) => <NotificationPrefs prefs={d.data} />}</Async>
          </Card>
          <SavingsCertificates />
        </div>
        <Card id="your-id" title="Your ID">
          <Async q={verification} lines={4}>
            {(v) => {
              const level = LEVEL_TEXT[v.currentLevel] ?? { title: v.currentLevel, body: '' };
              return (
                <>
                  <Notice tone={v.currentLevel === 'L0_PHONE' ? 'plain' : 'good'} title={level.title}>
                    {level.body}
                  </Notice>
                  {waiting && v.latest?.submittedAt && (
                    <Notice tone="info" title="We are checking your document">
                      Submitted. We will let you know when it is reviewed.
                    </Notice>
                  )}
                  {v.latest?.status === 'REJECTED' && (
                    <Notice tone="bad" title="We could not accept your document">
                      <Value value={v.latest.rejectionReason} /> Please send it again.
                    </Notice>
                  )}
                  {v.latest &&
                    !waiting &&
                    v.latest.status !== 'REJECTED' &&
                    v.latest.status !== 'APPROVED' && (
                      <p>
                        <StatusBadge value={v.latest.status} />
                      </p>
                    )}
                </>
              );
            }}
          </Async>
          {!ready && (
            <p className="kyc-hint">
              First add your full name and date of birth with “Edit profile”. They must match the document.
            </p>
          )}
          {waiting || level === 'L2_VERIFIED' ? null : level === 'L0_PHONE' ? (
            form
          ) : (
            <details className="all-rules">
              <summary>Get the full check</summary>
              {form}
            </details>
          )}
        </Card>
      </div>
      <section className="leave" aria-labelledby="leave-title">
        <h2 id="leave-title">Delete my account</h2>
        <p className="muted">
          The law asks us to keep financial records for some years. Everything else is removed.
          {me.deletionScheduledFor && ` Your account will be deleted ${formatDue(me.deletionScheduledFor)}.`}
        </p>
        {me.deletionScheduledFor ? (
          <Action opKey="DELETE /api/v1/users/me/deletion-request" label="Keep my account" />
        ) : (
          <Action opKey="POST /api/v1/users/me/deletion-request" label="Request deletion" />
        )}
      </section>
    </>
  );
}

const Missing = () => <span className="muted">Not added yet</span>;

function Line({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Two steps: the new number, then the code we send to it. */
function PhoneChange() {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  if (challengeId)
    return (
      <Action
        key={challengeId}
        opKey="POST /api/v1/users/me/phone-change/confirm"
        label="Confirm the new number"
        collapsed={false}
        given={{ challengeId }}
        copy={{
          intro: 'We sent a code to the new number.',
          fields: { code: { label: 'SMS code' } },
        }}
        doneText="Your phone number is changed."
      />
    );
  return (
    <Action
      opKey="POST /api/v1/users/me/phone-change"
      label="Change phone number"
      onDone={(r) => setChallengeId((r as { challengeId?: string } | null)?.challengeId ?? null)}
    />
  );
}
