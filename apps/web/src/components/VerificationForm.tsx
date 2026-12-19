'use client';

import { useState } from 'react';
import { Notice } from '@digital-ekub/web-kit/ui';
import { errorText, useCommand } from '@/lib/api';
import { FilePicker } from './FilePicker';

/** The document rules of the API (kyc/domain/requirements.ts); the API checks them again. */
export const LEVELS = {
  L1_BASIC: {
    label: 'Basic: join and organise private Ekubs',
    identity: ['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'PASSPORT', 'DRIVING_LICENSE'],
    numberRequired: false,
    selfie: false,
  },
  L2_VERIFIED: {
    label: 'Full: every kind of Ekub',
    identity: ['FAYDA_NATIONAL_ID', 'PASSPORT'],
    numberRequired: true,
    selfie: true,
  },
} as const;
type Level = keyof typeof LEVELS;

const DOC_LABELS: Record<string, string> = {
  FAYDA_NATIONAL_ID: 'Fayda national ID',
  KEBELE_ID: 'Kebele ID',
  PASSPORT: 'Passport',
  DRIVING_LICENSE: 'Driving licence',
};

/** Submit identity documents for a verification level (docs/10 §4). */
export function VerificationForm({ onDone }: { onDone?: () => void }) {
  const [level, setLevel] = useState<Level>('L1_BASIC');
  const rules = LEVELS[level];
  const [docType, setDocType] = useState<string>(rules.identity[0]);
  const [number, setNumber] = useState('');
  const [idFile, setIdFile] = useState<string | null>(null);
  const [selfie, setSelfie] = useState<string | null>(null);
  const submit = useCommand('post', '/api/v1/users/me/verification', { onSuccess: () => onDone?.() });

  const missing =
    !idFile || (rules.selfie && !selfie) || (rules.numberRequired && number.trim().length === 0);
  return (
    <form
      className="kyc-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (missing || !idFile) return;
        submit.mutate({
          body: {
            targetLevel: level,
            documents: [
              {
                type: docType as 'KEBELE_ID',
                fileId: idFile,
                ...(number.trim() ? { documentNumber: number.trim() } : {}),
              },
              ...(rules.selfie && selfie ? [{ type: 'SELFIE' as const, fileId: selfie }] : []),
            ],
          },
        });
      }}
    >
      <div className="field">
        <label htmlFor="kyc-level">Kind of check</label>
        <select
          id="kyc-level"
          value={level}
          onChange={(e) => {
            const next = e.target.value as Level;
            setLevel(next);
            setDocType(LEVELS[next].identity[0]);
          }}
        >
          {Object.entries(LEVELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="kyc-doc-type">Identity document</label>
        <select id="kyc-doc-type" value={docType} onChange={(e) => setDocType(e.target.value)}>
          {rules.identity.map((t) => (
            <option key={t} value={t}>
              {DOC_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <div className="field-label">
          <label htmlFor="kyc-doc-number">Document number</label>
          {!rules.numberRequired && <span className="optional">Optional</span>}
        </div>
        <input
          id="kyc-doc-number"
          maxLength={40}
          value={number}
          onChange={(e) => setNumber(e.target.value)}
        />
      </div>
      <FilePicker id="kyc-doc-file" label="Photo or scan of the document" onReady={setIdFile} />
      {rules.selfie && <FilePicker id="kyc-selfie" label="A photo of your face" onReady={setSelfie} />}
      {submit.error && (
        <Notice tone="bad" role="alert">
          {errorText(submit.error)}
        </Notice>
      )}
      {submit.isSuccess && (
        <Notice tone="good" role="status">
          Submitted. We will let you know when it is reviewed.
        </Notice>
      )}
      <div className="form-actions">
        <button
          type="submit"
          className={`primary ${submit.isPending ? 'busy' : ''}`}
          disabled={missing || submit.isPending}
        >
          Submit for review
        </button>
        {missing && (
          <span className="hint">
            Add the document{rules.selfie ? ' and a photo of your face' : ''} to continue.
          </span>
        )}
      </div>
    </form>
  );
}
