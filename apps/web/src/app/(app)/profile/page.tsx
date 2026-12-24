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
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

const LEVEL_TEXT: Record<string, { title: string; body: string }> = {
  L0_PHONE: {
    title: msg('Your ID is not checked yet'),
    body: msg('Most Ekubs ask for it, and you need it to organise one.'),
  },
  L1_BASIC: {
    title: msg('Your ID is checked'),
    body: msg('You can organise private Ekubs and join most groups.'),
  },
  L2_VERIFIED: { title: msg('Fully verified'), body: msg('You can join and organise every kind of Ekub.') },
};
const LOCALE_TEXT: Record<string, string> = {
  am: 'አማርኛ',
  om: 'Afaan Oromoo',
  en: 'English',
};
const PROFILE_FIELDS = ['givenName', 'fatherName', 'grandfatherName', 'displayName', 'dateOfBirth'] as const;

export default function Profile() {
  const me = useMe();
  const t = useT();
  const verification = useApi('/api/v1/users/me/verification');
  const prefs = useApi('/api/v1/users/me/notification-preferences');
  const latest = verification.data?.latest;
  const waiting = Boolean(latest && ['SUBMITTED', 'IN_REVIEW'].includes(latest.status));
  const level = verification.data?.currentLevel ?? me.kycLevel;
  const form = <VerificationForm onDone={() => void verification.refetch()} />;
  const p = me.profile;
  const name = p?.displayName ?? t('Your profile');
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
          <Card id="about" title={t('About you')}>
            <dl className="fields plain">
              <Line name={t('Full name')}>{fullName || <Missing />}</Line>
              <Line name={t('Born')}>{p?.dateOfBirth ? formatDay(p.dateOfBirth) : <Missing />}</Line>
              <Line name={t('Phone')}>
                <span className="num">{me.phoneMasked}</span>
              </Line>
              {address && <Line name={t('Address')}>{address}</Line>}
              <Line name={t('Paying record')}>
                <TrustBadge trust={me.trust} /> <span className="muted">{trustRecord(me.trust, t)}</span>
              </Line>
              <Line name={t('Messages in')}>{LOCALE_TEXT[me.preferredLocale] ?? 'English'}</Line>
            </dl>
            <div className="page-actions profile-actions">
              <Action
                opKey="PATCH /api/v1/users/me"
                label={t('Edit profile')}
                initial={{ ...p, preferredLocale: me.preferredLocale, etag: me.etag }}
                prefill={Object.fromEntries([...PROFILE_FIELDS, 'preferredLocale'].map((f) => [f, f]))}
                doneText={t('Profile saved.')}
              />
              <PhoneChange />
            </div>
          </Card>
          <Card id="messages" title={t('Messages')}>
            <Async q={prefs}>{(d) => <NotificationPrefs prefs={d.data} />}</Async>
          </Card>
          <SavingsCertificates />
        </div>
        <Card id="your-id" title={t('Your ID')}>
          <Async q={verification} lines={4}>
            {(v) => {
              const level = LEVEL_TEXT[v.currentLevel] ?? { title: v.currentLevel, body: '' };
              return (
                <>
                  <Notice tone={v.currentLevel === 'L0_PHONE' ? 'plain' : 'good'} title={t(level.title)}>
                    {level.body && t(level.body)}
                  </Notice>
                  {waiting && v.latest?.submittedAt && (
                    <Notice tone="info" title={t('We are checking your document')}>
                      {t('Submitted. We will let you know when it is reviewed.')}
                    </Notice>
                  )}
                  {v.latest?.status === 'REJECTED' && (
                    <Notice tone="bad" title={t('We could not accept your document')}>
                      <Value value={v.latest.rejectionReason} /> {t('Please send it again.')}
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
              {t(
                'First add your full name and date of birth with “Edit profile”. They must match the document.',
              )}
            </p>
          )}
          {waiting || level === 'L2_VERIFIED' ? null : level === 'L0_PHONE' ? (
            form
          ) : (
            <details className="all-rules">
              <summary>{t('Get the full check')}</summary>
              {form}
            </details>
          )}
        </Card>
      </div>
      <section className="leave" aria-labelledby="leave-title">
        <h2 id="leave-title">{t('Delete my account')}</h2>
        <p className="muted">
          {t('The law asks us to keep financial records for some years. Everything else is removed.')}
          {me.deletionScheduledFor &&
            ` ${t('Your account will be deleted {date}.', { date: formatDue(me.deletionScheduledFor) })}`}
        </p>
        {me.deletionScheduledFor ? (
          <Action opKey="DELETE /api/v1/users/me/deletion-request" label={t('Keep my account')} />
        ) : (
          <Action opKey="POST /api/v1/users/me/deletion-request" label={t('Request deletion')} />
        )}
      </section>
    </>
  );
}

function Missing() {
  const t = useT();
  return <span className="muted">{t('Not added yet')}</span>;
}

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
  const t = useT();
  const [challengeId, setChallengeId] = useState<string | null>(null);
  if (challengeId)
    return (
      <Action
        key={challengeId}
        opKey="POST /api/v1/users/me/phone-change/confirm"
        label={t('Confirm the new number')}
        collapsed={false}
        given={{ challengeId }}
        copy={{
          intro: t('We sent a code to the new number.'),
          fields: { code: { label: t('SMS code') } },
        }}
        doneText={t('Your phone number is changed.')}
      />
    );
  return (
    <Action
      opKey="POST /api/v1/users/me/phone-change"
      label={t('Change phone number')}
      onDone={(r) => setChallengeId((r as { challengeId?: string } | null)?.challengeId ?? null)}
    />
  );
}
