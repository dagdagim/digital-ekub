'use client';

import { useEffect, useRef, useState } from 'react';
import { formatDue } from '@/components/ekub';
import { ProviderLogo } from '@/components/ProviderLogo';
import { Async, Icon, Money, Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { providerName } from '@/lib/form-copy';
import { useT } from '@/i18n/I18n';
import { msg } from '@/i18n/translate';

type Pending = Data<'/api/v1/contribution-records/pending-attestation'>[number];

const METHOD: Record<string, string> = {
  CASH: msg('Cash, by hand'),
  MOBILE_MONEY_P2P: msg('Mobile money'),
  BANK_TRANSFER: msg('Bank transfer'),
  OTHER: msg('Other'),
};

/**
 * Payments other members say they sent you (or the organizer collects for): what to look for in
 * your own bank or wallet — the transaction ID, the amount, the account — and the screenshot if
 * there is one. Then "Yes, I received it" or "No". Hidden while there are none.
 */
export function ConfirmPayments() {
  const q = useApi('/api/v1/contribution-records/pending-attestation');
  const t = useT();
  if (q.isPending || (q.isSuccess && q.data.length === 0)) return null;
  return (
    <section className="panel" aria-labelledby="confirm-title">
      <div className="panel-head">
        <h2 id="confirm-title">{t('Did this money reach you?')}</h2>
      </div>
      <div className="panel-body">
        <Async q={q}>
          {(rows) => (
            <div className="stack">
              {rows.map((r) => (
                <ConfirmItem key={r.id} r={r} />
              ))}
            </div>
          )}
        </Async>
      </div>
    </section>
  );
}

function ConfirmItem({ r }: { r: Pending }) {
  const t = useT();
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState('');
  const attest = useCommand('post', '/api/v1/contribution-records/{id}/attest', {
    invalidates: ['/api/v1/contribution-records/pending-attestation'],
  });
  const reference = r.externalReference?.toUpperCase() ?? null;
  const decided = attest.isSuccess;
  if (decided) {
    return (
      <Notice tone="good" role="status">
        {attest.variables?.body?.decision === 'CONFIRM'
          ? t('Thank you. {name}’s payment is confirmed.', { name: r.payer })
          : t('Sent. {name} sees your reason and can send it again.', { name: r.payer })}
      </Notice>
    );
  }
  return (
    <article className="confirm-card" aria-label={t('{name} says they paid you', { name: r.payer })}>
      <header className="confirm-card-head">
        <div>
          <h3>{t('{name} says they paid you', { name: r.payer })}</h3>
          <p className="confirm-card-meta">
            {r.group.name} · {t('Round {n}', { n: r.roundNumber })} · {formatDue(r.paidAt)}
          </p>
        </div>
        <Money value={r.amount} size="lg" />
      </header>

      <dl className="confirm-facts">
        <div>
          <dt>{t('Transaction ID')}</dt>
          <dd className="confirm-ref">{reference ?? t('None given')}</dd>
        </div>
        <div>
          <dt>{t('Amount')}</dt>
          <dd>
            <Money value={r.amount} />
          </dd>
        </div>
        <div>
          <dt>{t('How')}</dt>
          <dd>
            {r.providerCode ? providerName(r.providerCode) : t(METHOD[r.method ?? 'OTHER'] ?? METHOD.OTHER!)}
          </dd>
        </div>
        {r.sentTo && (
          <div className="confirm-sent-to">
            <dt>{t('Sent to your account')}</dt>
            <dd>
              <ProviderLogo code={r.sentTo.providerCode} />
              <span>
                {providerName(r.sentTo.providerCode)} <span className="num">{r.sentTo.accountMasked}</span>
                <br />
                <small>{r.sentTo.accountName}</small>
              </span>
            </dd>
          </div>
        )}
      </dl>

      {r.hasEvidence && <Screenshot id={r.id} />}

      {r.riskFlags.length > 0 && (
        <Notice tone="warn">{t('Look at this one carefully: something about it is unusual.')}</Notice>
      )}

      <p className="confirm-check">
        <Icon name="shield" size={14} />{' '}
        {t('Open your bank or wallet and check that this money arrived before you answer.')}
      </p>

      {attest.error && (
        <Notice tone="bad" role="alert">
          {errorText(attest.error)}
        </Notice>
      )}

      {!refusing ? (
        <div className="form-actions">
          <button
            type="button"
            className={`primary ${attest.isPending ? 'busy' : ''}`}
            disabled={attest.isPending}
            onClick={() => attest.mutate({ params: { id: r.id }, body: { decision: 'CONFIRM' } })}
          >
            <Icon name="check" /> {t('Yes, I received it')}
          </button>
          <button type="button" className="ghost" onClick={() => setRefusing(true)}>
            {t('No')}
          </button>
        </div>
      ) : (
        <form
          className="stack tight"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length < 3) return;
            attest.mutate({ params: { id: r.id }, body: { decision: 'DENY', reason: reason.trim() } });
          }}
        >
          <div className="field">
            <label htmlFor={`deny-${r.id}`}>
              {t('What is wrong? {name} will see this.', { name: r.payer })}
            </label>
            <input
              id={`deny-${r.id}`}
              value={reason}
              maxLength={300}
              placeholder={t('For example: no money arrived, or a different amount')}
              onChange={(e) => setReason(e.target.value)}
              required
              minLength={3}
            />
          </div>
          <div className="form-actions">
            <button
              type="submit"
              className={`danger ${attest.isPending ? 'busy' : ''}`}
              disabled={reason.trim().length < 3 || attest.isPending}
            >
              {t('No, I did not receive it')}
            </button>
            <button type="button" className="ghost" onClick={() => setRefusing(false)}>
              {t('Cancel')}
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

/** The payer's screenshot, small; tap for full size. A PDF opens in its own view. */
function Screenshot({ id }: { id: string }) {
  const t = useT();
  const src = `/bff/api/v1/contribution-records/${id}/evidence`;
  const [open, setOpen] = useState(false);
  // Not an image (a PDF), or it could not load: offer it to open on its own.
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  if (failed) {
    return (
      <a className="button small" href={src} target="_blank" rel="noopener">
        <Icon name="receipt" /> {t('Open the proof they sent')}
      </a>
    );
  }
  return (
    <>
      <button type="button" className="confirm-shot" onClick={() => setOpen(true)}>
        <img src={src} alt={t('Screenshot of the transfer')} onError={() => setFailed(true)} />
        <span>{t('Tap to see it full size')}</span>
      </button>
      <dialog
        ref={dialog}
        className="shot-view"
        onClose={() => setOpen(false)}
        onClick={() => setOpen(false)}
      >
        <img src={src} alt={t('Screenshot of the transfer')} />
        <button type="button" className="shot-close" aria-label={t('Close')}>
          <Icon name="x" />
        </button>
      </dialog>
    </>
  );
}
