'use client';

import { useState } from 'react';
import { call } from '@digital-ekub/web-kit/client';
import { formatDay } from '@/components/ekub';
import { Card, Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { birr } from '@/lib/certificate';

type Certificate = Data<'/api/v1/users/me/savings-certificates'>[number];

/**
 * A savings certificate: a PDF of the customer's Ekub record with a QR code, for a bank, a
 * microfinance office or a landlord. Whoever scans the code sees that it is genuine.
 */
export function SavingsCertificates() {
  const q = useApi('/api/v1/users/me/savings-certificates');
  const issue = useCommand('post', '/api/v1/users/me/savings-certificates', {
    invalidates: ['/api/v1/users/me/savings-certificates'],
  });
  const list = q.data ?? [];
  return (
    <Card
      id="certificate"
      title="Savings certificate"
      description="A PDF of your Ekub record, with a QR code anyone can scan to check it is genuine. Banks and microfinance offices can use it."
    >
      {list.length > 0 && (
        <ul className="cert-list">
          {list.map((c) => (
            <CertificateRow key={c.id} c={c} />
          ))}
        </ul>
      )}
      {issue.error && (
        <Notice tone="bad" role="alert">
          {errorText(issue.error)}
        </Notice>
      )}
      <button
        type="button"
        className={`${list.length ? '' : 'primary'} ${issue.isPending ? 'busy' : ''}`}
        disabled={issue.isPending}
        onClick={() => issue.mutate({})}
      >
        {list.length ? 'Make a new one with today’s record' : 'Make my certificate'}
      </button>
    </Card>
  );
}

function CertificateRow({ c }: { c: Certificate }) {
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const revoke = useCommand('post', '/api/v1/users/me/savings-certificates/{id}/revoke', {
    invalidates: ['/api/v1/users/me/savings-certificates'],
  });
  const download = async () => {
    setError(null);
    try {
      const { url } = await call<{ url: string }>(
        'GET',
        `/api/v1/users/me/savings-certificates/${encodeURIComponent(c.id)}/document-url`,
      );
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      setError(errorText(e));
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(c.verifyUrl);
      setCopied(true);
    } catch {
      setError('Copying is blocked here. Open the PDF and share it instead.');
    }
  };
  return (
    <li className={c.revokedAt ? 'revoked' : undefined}>
      <div className="cert-row-head">
        <strong className="num">{c.number}</strong>
        <span className="hint">
          {c.revokedAt ? `Withdrawn ${formatDay(c.revokedAt)}` : `Made ${formatDay(c.issuedAt)}`}
        </span>
      </div>
      <p className="hint">
        {c.totals.ekubs} Ekub{c.totals.ekubs === 1 ? '' : 's'} · paid in {birr(c.totals.paid)} · received{' '}
        {birr(c.totals.received)}
      </p>
      {!c.revokedAt && (
        <div className="row-links">
          <button type="button" className="link" onClick={() => void download()}>
            Download the PDF
          </button>
          <button type="button" className="link" onClick={() => void copy()}>
            {copied ? 'Link copied' : 'Copy the check link'}
          </button>
          {sure ? (
            <button
              type="button"
              className="link danger"
              disabled={revoke.isPending}
              onClick={() => revoke.mutate({ params: { id: c.id } })}
            >
              Yes, withdraw it
            </button>
          ) : (
            <button type="button" className="link" onClick={() => setSure(true)}>
              Withdraw
            </button>
          )}
        </div>
      )}
      {sure && !c.revokedAt && (
        <p className="hint">
          Whoever scans it will see it was withdrawn. You can make a new one at any time.
        </p>
      )}
      {(error || revoke.error) && <span className="field-error">{error ?? errorText(revoke.error)}</span>}
    </li>
  );
}
