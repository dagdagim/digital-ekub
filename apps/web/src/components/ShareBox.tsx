'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui';
import { Qr } from './Qr';
import { useT } from '@/i18n/I18n';

/** A link to pass on: its QR code to scan or print, Telegram, and copy. */
export function ShareBox({ link, telegram, label }: { link: string; telegram: string; label: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="share-box">
      <Qr text={link} label={label} size={148} />
      <div className="share-actions">
        <a className="button small primary" href={telegram} target="_blank" rel="noreferrer noopener">
          <Icon name="send" /> {t('Share on Telegram')}
        </a>
        <button
          type="button"
          className="small"
          onClick={() => {
            void navigator.clipboard.writeText(link).then(() => setCopied(true));
          }}
        >
          <Icon name={copied ? 'check' : 'copy'} /> {copied ? t('Copied') : t('Copy the link')}
        </button>
        <p className="hint">{t('People can also scan the code with their phone camera.')}</p>
      </div>
    </div>
  );
}
