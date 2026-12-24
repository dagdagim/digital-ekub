'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { RulesSummary } from '@/components/ekub';
import { Card, Icon, Money, Notice, PageHead, Stat, Stats, StatusBadge } from '@/components/ui';
import { errorText, useCommand } from '@/lib/api';
import { invitationSecret, TOKEN_FRAGMENT } from '@/lib/invite';
import { useT } from '@/i18n/I18n';
import { TrustBadge } from '@/components/turns';

/**
 * Joining with an invitation: preview the Ekub and its agreement first, then accept that exact
 * agreement (the API checks the agreement hash, so the rules cannot change in between).
 */
export default function Invitations() {
  const router = useRouter();
  const t = useT();
  const [code, setCode] = useState('');
  const [touched, setTouched] = useState(false);
  const preview = useCommand('post', '/api/v1/invitations/preview', { invalidates: [] });
  const accept = useCommand('post', '/api/v1/invitations/accept');
  const data = preview.data;
  // The agreement shown is the one accepted: the API refuses a hash that no longer matches.
  const agreement = data?.rules.agreement as { hash?: unknown; text?: unknown } | undefined;
  const agreementHash = typeof agreement?.hash === 'string' ? agreement.hash : undefined;
  const secret = invitationSecret(code);
  const invalid = touched && code.trim() !== '' && !secret;

  // Arriving from an invitation link (/i/<token>): take the token from the fragment, then clear it.
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash.startsWith(TOKEN_FRAGMENT)) return;
    const found = invitationSecret(hash.slice(TOKEN_FRAGMENT.length));
    window.history.replaceState(null, '', window.location.pathname);
    if (found && 'token' in found) {
      setCode(found.token);
      preview.mutate({ body: found });
    }
    // Once, on arrival.
  }, []);

  return (
    <div className="join">
      <PageHead
        title={t('Join with an invitation')}
        sub={t(
          'Enter the code or paste the link the organizer sent you. You see the Ekub and its agreement before you join.',
        )}
      />
      <Card>
        <form
          className="join-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (secret) preview.mutate({ body: secret });
          }}
        >
          <div className="field">
            <div className="field-label">
              <label htmlFor="invite-code">{t('Invitation code')}</label>
            </div>
            <input
              id="invite-code"
              className="code-input"
              value={code}
              placeholder="K7Q2-M9XB"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={invalid || undefined}
              aria-describedby="invite-code-help"
              onChange={(e) => setCode(e.target.value)}
              onBlur={() => setTouched(true)}
              required
            />
            {invalid ? (
              <span className="field-error" id="invite-code-help">
                {t('Enter the 8-character code (like K7Q2-M9XB) or the whole link.')}
              </span>
            ) : (
              <span className="hint" id="invite-code-help">
                {t('8 characters, or the whole invitation link.')}
              </span>
            )}
          </div>
          <div className="field-label-spacer">
            <button
              type="submit"
              className={`primary ${preview.isPending ? 'busy' : ''}`}
              disabled={preview.isPending}
            >
              {t('Preview')}
            </button>
          </div>
        </form>
        {preview.error && (
          <Notice tone="bad" role="alert" title={t('We could not open this invitation')}>
            {errorText(preview.error)}
          </Notice>
        )}
      </Card>

      {data && (
        <section aria-labelledby="preview-title">
          <div className="preview-head">
            <div className="page-head-title">
              <span className="eyebrow">{t('You are invited to')}</span>
              <h2 id="preview-title" className="preview-title">
                {data.name}
              </h2>
              <div className="meta">
                <StatusBadge value={data.status} />
                <span className="ref">{data.referenceCode}</span>
                <span>
                  {t('Organised by {name}', { name: data.organizer.displayName })}
                  {data.organizer.verified && (
                    <span className="verified">
                      {' '}
                      <Icon name="shield" /> {t('verified')}
                    </span>
                  )}
                </span>
                <span className="organizer-record">
                  {t("Organizer's payment record")} <TrustBadge trust={data.organizer.trust} />
                </span>
              </div>
            </div>
          </div>
          {data.description && <p className="sub">{data.description}</p>}
          <Stats label={t('Invitation summary')}>
            <Stat label={t('You pay each round')} value={<Money value={data.rules.contribution} />} />
            <Stat label={t('Pot each round')} value={<Money value={data.payoutPerRound} />} tone="accent" />
            <Stat
              label={t('Places left')}
              value={<span className="num">{data.capacityLeft}</span>}
              note={t('of {total}', { total: data.rules.maxMembers })}
            />
          </Stats>
          <Card title={t('The agreement')}>
            <RulesSummary rules={data.rules} />
            <div className="accept-bar">
              <p>
                {t(
                  'By joining you agree to the rules shown above. The organizer and members are told you joined.',
                )}
              </p>
              <button
                className={`primary ${accept.isPending ? 'busy' : ''}`}
                disabled={accept.isPending || !agreementHash || !secret}
                onClick={() =>
                  accept.mutate(
                    { body: { ...secret!, agreementHash: agreementHash! } },
                    {
                      onSuccess: (r) => {
                        router.push(r?.groupId ? `/ekubs/${r.groupId}` : '/ekubs');
                      },
                    },
                  )
                }
              >
                {t('Accept and join')}
              </button>
            </div>
            {accept.error && (
              <Notice tone="bad" role="alert">
                {errorText(accept.error)}
              </Notice>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
