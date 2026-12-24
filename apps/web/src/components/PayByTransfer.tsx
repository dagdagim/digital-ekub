'use client';

import { useState } from 'react';
import { useT, type T } from '@/i18n/I18n';
import { ApiError } from '@digital-ekub/web-kit/client';
import { formatDue } from '@/components/ekub';
import { FilePicker } from '@/components/FilePicker';
import { ProviderLogo } from '@/components/ProviderLogo';
import { Async, Card, Money, Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { providerName } from '@/lib/form-copy';
import { cleanReference, localNow, PURPOSE_TEXT, TRANSFER_ERRORS, TRANSFER_STATUS } from '@/lib/transfer';

type Account = Data<'/api/v1/company-accounts'>['data'][number];
type Amount = { amount: string; currency: string };
export type TransferPurpose = 'SUBSCRIPTION_INVOICE' | 'FEATURED_LISTING';

function transferError(e: unknown, t: T): string {
  if (e instanceof ApiError && TRANSFER_ERRORS[e.problem.code]) return t(TRANSFER_ERRORS[e.problem.code]!);
  return errorText(e);
}

/**
 * Paying Digital Ekub by transfer: where to send the money, then "I sent it" with the
 * transaction ID or a screenshot. Staff check it against the statement and confirm.
 */
export function PayByTransfer({
  purpose,
  targetId,
  amount,
  accounts,
  onDone,
}: {
  purpose: TransferPurpose;
  targetId: string;
  amount: Amount;
  /** The accounts the API returned with the request; fetched when not given. */
  accounts?: Account[];
  onDone?: () => void;
}) {
  const t = useT();
  const fetched = useApi('/api/v1/company-accounts', {}, { enabled: !accounts });
  const list = accounts ?? fetched.data?.data;
  const [account, setAccount] = useState<string>('');
  const [paidAt, setPaidAt] = useState(localNow());
  const [reference, setReference] = useState('');
  const [fileId, setFileId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const report = useCommand('post', '/api/v1/manual-payments', {
    invalidates: [
      '/api/v1/manual-payments',
      '/api/v1/invoices',
      '/api/v1/ekubs/{id}/featured',
      '/api/v1/subscriptions/me',
    ],
    onSuccess: () => onDone?.(),
  });
  const chosen = account || (list?.length === 1 ? list[0]!.id : '');
  const proof = cleanReference(reference).length >= 4 || fileId !== null;

  if (report.isSuccess) {
    return (
      <Notice tone="good" role="status">
        {t(
          'Thank you. We check transfers against our statement, usually within one working day, and send you a message when it is confirmed.',
        )}
      </Notice>
    );
  }
  if (!list) return <p className="muted">{t('Loading where to send it…')}</p>;
  if (list.length === 0) {
    return <Notice tone="warn">{t('Paying by transfer is not open yet. Try again later.')}</Notice>;
  }
  return (
    <form
      className="stack transfer"
      onSubmit={(e) => {
        e.preventDefault();
        if (!chosen || !proof) return;
        const ref = cleanReference(reference);
        report.mutate({
          body: {
            purpose,
            targetId,
            companyAccountId: chosen,
            amount: amount.amount,
            paidAt: new Date(paidAt).toISOString(),
            ...(ref ? { externalReference: ref } : {}),
            ...(fileId ? { evidenceFileId: fileId } : {}),
          },
        });
      }}
    >
      <p>
        {t('Send exactly')} <Money value={amount} /> {t('to one of these accounts:')}
      </p>
      <ul className="transfer-accounts" role="radiogroup" aria-label={t('Account you sent it to')}>
        {list.map((a) => (
          <li key={a.id}>
            <label className={chosen === a.id ? 'selected' : undefined}>
              <input
                type="radio"
                name="transfer-account"
                value={a.id}
                checked={chosen === a.id}
                onChange={() => setAccount(a.id)}
              />
              <ProviderLogo code={a.providerCode} />
              <span className="list-main">
                <span className="list-title">{providerName(a.providerCode)}</span>
                <span className="list-meta">
                  <span>{a.accountName}</span>
                  <span className="num">{a.accountNumber}</span>
                </span>
              </span>
              <button
                type="button"
                className="small"
                onClick={() =>
                  void navigator.clipboard.writeText(a.accountNumber).then(() => setCopied(a.id))
                }
              >
                {copied === a.id ? t('Copied') : t('Copy number')}
              </button>
            </label>
          </li>
        ))}
      </ul>
      <div className="field">
        <label htmlFor="transfer-when">{t('When you sent it')}</label>
        <input
          id="transfer-when"
          type="datetime-local"
          max={localNow()}
          value={paidAt}
          onChange={(e) => setPaidAt(e.target.value)}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="transfer-ref">{t('Transaction ID')}</label>
        <input
          id="transfer-ref"
          autoComplete="off"
          maxLength={200}
          placeholder={t('From the SMS or the receipt')}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />
      </div>
      <FilePicker
        id="transfer-shot"
        label={t('Or a screenshot of the transfer')}
        purpose="ATTESTATION_EVIDENCE"
        hint={t('A screenshot or photo of the confirmation. One of the two is enough.')}
        onReady={setFileId}
      />
      {report.error && (
        <Notice tone="bad" role="alert">
          {transferError(report.error, t)}
        </Notice>
      )}
      <div className="form-actions">
        <button
          type="submit"
          className={`primary ${report.isPending ? 'busy' : ''}`}
          disabled={!chosen || !proof || report.isPending}
        >
          {t('I sent it')}
        </button>
      </div>
    </form>
  );
}

/** What the customer paid by transfer and how the check went. */
export function MyTransfers() {
  const t = useT();
  const q = useApi('/api/v1/manual-payments');
  if (!q.data?.data.length) return null;
  return (
    <Card id="transfers" title={t('Your transfers')}>
      <Async q={q}>
        {(d) => (
          <ul className="list">
            {d.data.map((p) => (
              <li key={p.id} className="list-row no-lead">
                <span className="list-main">
                  <span className="list-title">{t(PURPOSE_TEXT[p.purpose] ?? p.purpose)}</span>
                  <span className="list-meta">
                    <span>{t('Sent {date}', { date: formatDue(p.paidAt) })}</span>
                    {p.externalReference && <span className="num">{p.externalReference}</span>}
                    {p.rejectionReason && <span className="late">{p.rejectionReason}</span>}
                  </span>
                </span>
                <span className="row-end">
                  <Money value={p.amount} />
                  <span
                    className={`badge ${p.status === 'APPROVED' ? 'good' : p.status === 'REJECTED' ? 'bad' : 'warn'}`}
                  >
                    {t(TRANSFER_STATUS[p.status] ?? p.status)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Async>
    </Card>
  );
}
