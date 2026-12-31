'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { useLocale, useT } from '@/i18n/I18n';

export type OrganizerAgreement = Data<'/api/v1/users/me/organizer-agreement'>;

const AGREEMENT = '/api/v1/users/me/organizer-agreement';

/** "2.5%", or "2.5% + 10 birr"; null when Digital Ekub takes nothing. */
function commission(a: OrganizerAgreement, birr: string): string | null {
  const pct = a.basisPoints > 0 ? `${a.basisPoints / 100}%` : null;
  const fixed =
    a.fixedAmount && Number(a.fixedAmount) > 0 ? `${a.fixedAmount.replace(/\.00$/, '')} ${birr}` : null;
  return pct && fixed ? `${pct} + ${fixed}` : (pct ?? fixed);
}

/** The organizer agreement for an Ekub paid through the Digital Ekub account (terms change → read again). */
export function useOrganizerAgreement(enabled: boolean) {
  return useApi(AGREEMENT, {}, { enabled });
}

/**
 * The written terms an organizer accepts before running an Ekub through Digital Ekub's account:
 * the commission first, in words they can't miss, then every clause in the reader's language.
 */
export function OrganizerTerms({ agreement }: { agreement: OrganizerAgreement }) {
  const t = useT();
  const locale = useLocale();
  const qc = useQueryClient();
  const accept = useCommand('post', '/api/v1/users/me/organizer-agreement/accept', {
    invalidates: [AGREEMENT],
    // Staff changed the rate while it was open: show the new terms.
    onError: () => qc.invalidateQueries({ queryKey: [AGREEMENT] }),
  });
  const text = agreement.text[locale] ?? agreement.text.en;
  const cut = commission(agreement, t('birr'));

  return (
    <section className="org-terms" aria-labelledby="org-terms-title">
      <p className="org-terms-rate">
        {cut
          ? t('Digital Ekub keeps {rate} of each pot.')
              .split('{rate}')
              .map((part, i) => (i === 0 ? part : [<strong key="rate">{cut}</strong>, part]))
          : t('Digital Ekub keeps no commission for now.')}
      </p>
      <h3 id="org-terms-title">{text.title}</h3>
      <ol>
        {text.clauses.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      {agreement.accepted ? (
        <p className="org-terms-done" role="status">
          {t('You accepted these terms on {date}.', {
            date: new Date(agreement.acceptedAt!).toLocaleDateString(locale === 'en' ? 'en-GB' : locale, {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }),
          })}
        </p>
      ) : (
        <>
          {agreement.changedSinceLastAcceptance && (
            <Notice tone="warn">
              {t('The terms changed since you last accepted them. Read them again.')}
            </Notice>
          )}
          {accept.error && (
            <Notice tone="bad" role="alert">
              {errorText(accept.error)}
            </Notice>
          )}
          <button
            type="button"
            className={`primary ${accept.isPending ? 'busy' : ''}`}
            disabled={accept.isPending}
            onClick={() => accept.mutate({ body: { textHash: agreement.textHash, locale } })}
          >
            {accept.isPending ? t('Saving…') : t('I accept these terms')}
          </button>
        </>
      )}
    </section>
  );
}
