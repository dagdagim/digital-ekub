'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui';
import { formatDue } from '@/components/ekub';
import { isTelegramShare } from '@/lib/share';
import { ShareBox } from './ShareBox';

/** The code or link of a new invitation, large enough to read out, with a copy button. */
export function InviteResult({ result }: { result: unknown }) {
  const r = (result ?? {}) as { code?: string; link?: string; expiresAt?: string; telegramShareUrl?: string };
  const secret = r.code ?? r.link;
  const [copied, setCopied] = useState(false);
  if (!secret) return <p className="invite-note">We sent the invitation by SMS.</p>;
  return (
    <div className="invite">
      <output className={r.code ? 'invite-code' : 'invite-link'}>{secret}</output>
      <button
        type="button"
        className="small"
        onClick={() => {
          void navigator.clipboard.writeText(secret).then(() => setCopied(true));
        }}
      >
        <Icon name={copied ? 'check' : 'copy'} /> {copied ? 'Copied' : 'Copy'}
      </button>
      {r.link && isTelegramShare(r.telegramShareUrl) && (
        <ShareBox link={r.link} telegram={r.telegramShareUrl} label="The invitation link as a QR code" />
      )}
      <p className="invite-note">
        Send it only to people you trust. You see it once
        {r.expiresAt && `; it works until ${formatDue(r.expiresAt)}`}.
      </p>
    </div>
  );
}

/** What to do next after starting a payment with a wallet. */
export function PaymentResult({ result }: { result: unknown }) {
  const r = (result ?? {}) as {
    nextAction?: { instructions?: string; url?: string } | null;
    payment?: { nextAction?: { instructions?: string; url?: string } | null };
  };
  const next = r.nextAction ?? r.payment?.nextAction;
  return (
    <>
      <p>{next?.instructions ?? 'We are waiting for the payment. This page updates by itself.'}</p>
      {next?.url && (
        <a className="button primary small" href={next.url} rel="noreferrer noopener">
          Continue to pay <Icon name="external" />
        </a>
      )}
    </>
  );
}
