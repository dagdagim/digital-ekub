'use client';

import { useEffect, useRef, useState } from 'react';
import { call, newIdempotencyKey } from '@digital-ekub/web-kit/client';
import { Notice } from '@/components/ui';
import { errorText, useCommand } from '@/lib/api';
import { FilePicker } from './FilePicker';
import { Qr } from './Qr';
import {
  CARDS,
  DOC_LABELS,
  FACE_HINT,
  FACES,
  fanLooksRight,
  LEVELS,
  missingFor,
  PHOTO_HINT,
  photosFrom,
  type Level,
} from '@/lib/kyc-check';
import { useT } from '@/i18n/I18n';

/** Submit identity documents for a verification level (docs/10 §4). */
export function VerificationForm({ onDone }: { onDone?: () => void }) {
  const t = useT();
  const [level, setLevel] = useState<Level>('L1_BASIC');
  const rules = LEVELS[level];
  const [docType, setDocType] = useState<string>(rules.identity[0]);
  const [number, setNumber] = useState('');
  const [files, setFiles] = useState<Record<string, string | null>>({});
  const submit = useCommand('post', '/api/v1/users/me/verification', { onSuccess: () => onDone?.() });
  const file = (slot: string) => (id: string | null) => setFiles((f) => ({ ...f, [slot]: id }));
  const isFan = docType === 'FAYDA_NATIONAL_ID';
  const needsBack = rules.full && CARDS.has(docType);
  const missing = missingFor(level, docType, number, files);

  return (
    <form
      className="kyc-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (missing.length || !files.FRONT) return;
        const clean = number.replace(/[\s-]/g, '');
        submit.mutate({
          body: {
            targetLevel: level,
            documents: [
              {
                type: docType as 'KEBELE_ID',
                fileId: files.FRONT,
                ...(clean ? { documentNumber: clean } : {}),
              },
              ...(needsBack && files.ID_BACK ? [{ type: 'ID_BACK' as const, fileId: files.ID_BACK }] : []),
              ...(rules.full
                ? FACES.flatMap(([f]) => (files[f] ? [{ type: f, fileId: files[f]! }] : []))
                : []),
            ],
          },
        });
      }}
    >
      <div className="field">
        <label htmlFor="kyc-level">{t('Kind of check')}</label>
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
              {t(v.label)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="kyc-doc-type">{t('Identity document')}</label>
        <select id="kyc-doc-type" value={docType} onChange={(e) => setDocType(e.target.value)}>
          {rules.identity.map((d) => (
            <option key={d} value={d}>
              {t(DOC_LABELS[d] ?? d)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <div className="field-label">
          <label htmlFor="kyc-doc-number">
            {isFan && rules.numberRequired ? t('Fayda number (FAN)') : t('Document number')}
          </label>
          {!rules.numberRequired && <span className="optional">{t('Optional')}</span>}
        </div>
        <input
          id="kyc-doc-number"
          maxLength={40}
          inputMode={isFan ? 'numeric' : undefined}
          value={number}
          aria-describedby={isFan && rules.numberRequired ? 'kyc-fan-hint' : undefined}
          onChange={(e) => setNumber(e.target.value)}
        />
        {isFan && rules.numberRequired && (
          <span
            id="kyc-fan-hint"
            className={number.trim() && !fanLooksRight(number) ? 'field-error' : 'hint'}
          >
            {number.trim() && !fanLooksRight(number)
              ? t('The FAN has 16 digits.')
              : t('The 16 digits printed on your Fayda card.')}
          </span>
        )}
      </div>
      {rules.full && (
        <PhoneHandoff
          onPhotos={(got, front) => {
            setFiles((f) => ({ ...f, ...got }));
            if (front && (rules.identity as readonly string[]).includes(front)) setDocType(front);
          }}
        />
      )}
      <FilePicker
        id="kyc-doc-file"
        label={needsBack ? t('Front of the ID') : t('Photo of the document')}
        onReady={file('FRONT')}
        hint={PHOTO_HINT}
      />
      {needsBack && (
        <FilePicker
          id="kyc-doc-back"
          label={t('Back of the ID')}
          onReady={file('ID_BACK')}
          hint={PHOTO_HINT}
        />
      )}
      {rules.full &&
        FACES.map(([f, label]) => (
          <FilePicker
            key={f}
            id={`kyc-${f.toLowerCase()}`}
            label={t(label)}
            onReady={file(f)}
            hint={FACE_HINT}
          />
        ))}
      {submit.error && (
        <Notice tone="bad" role="alert">
          {errorText(submit.error)}
        </Notice>
      )}
      {submit.isSuccess && (
        <Notice tone="good" role="status">
          {t('Submitted. We will let you know when it is reviewed.')}
        </Notice>
      )}
      <div className="form-actions">
        <button
          type="submit"
          className={`primary ${submit.isPending ? 'busy' : ''}`}
          disabled={missing.length > 0 || submit.isPending}
        >
          {t('Submit for review')}
        </button>
        {missing.length > 0 && (
          <span className="hint">
            {t('Still needed: {list}.', { list: missing.map((m) => t(m)).join(', ') })}
          </span>
        )}
      </div>
    </form>
  );
}

interface Handoff {
  id: string;
  status: string;
  files: Record<string, string>;
  missing: string[];
  token?: string;
}

/**
 * Take the photos with the phone instead: a QR opens /k/<code> on the phone, and the photos it
 * takes arrive here while this page checks every few seconds.
 */
function PhoneHandoff({ onPhotos }: { onPhotos: (files: Record<string, string>, front?: string) => void }) {
  const t = useT();
  const [h, setH] = useState<Handoff | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const report = useRef(onPhotos);
  report.current = onPhotos;
  const open = !!h && ['WAITING', 'CONNECTED'].includes(h.status);

  const id = h?.id;
  useEffect(() => {
    if (!open || !id) return;
    const timer = setInterval(async () => {
      try {
        const next = await call<Handoff>('GET', `/api/v1/kyc/handoffs/${id}`);
        setH((old) => ({ ...next, token: old?.token }));
        const { files, front } = photosFrom(next.files);
        if (Object.keys(files).length) report.current(files, front);
      } catch {
        // A missed check is retried on the next tick.
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [open, id]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await call<Handoff>('POST', '/api/v1/kyc/handoffs', {
        idempotencyKey: newIdempotencyKey(),
      });
      setH(res);
      setLink(`${window.location.origin}/k/${res.token}`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!h) return;
    try {
      setH(await call<Handoff>('POST', `/api/v1/kyc/handoffs/${h.id}/cancel`));
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="handoff-box">
      {link && h && open ? (
        <>
          <Qr text={link} label={t("Scan with your phone's camera to take the photos there")} size={168} />
          <div>
            <strong>
              {h.status === 'CONNECTED' ? t('Your phone is connected') : t('Scan this with your phone')}
            </strong>
            <p className="hint">
              {h.status === 'CONNECTED'
                ? t('Take the photos on the phone. {n} still to take.', { n: h.missing.length })
                : t('Open the camera and point it at the code. It works for 10 minutes.')}
            </p>
            <button type="button" onClick={() => void cancel()}>
              {t('Stop using the phone')}
            </button>
          </div>
        </>
      ) : h?.status === 'COMPLETED' ? (
        <Notice tone="good" role="status">
          {t('The photos from your phone are in. Check the number, then submit.')}
        </Notice>
      ) : (
        <div>
          <strong>{t('No camera here?')}</strong>
          <p className="hint">{t('Take the ID and face photos with your phone. Nothing to install.')}</p>
          <button type="button" className={busy ? 'busy' : ''} onClick={() => void start()}>
            {t("Use my phone's camera")}
          </button>
          {h?.status === 'EXPIRED' && <p className="hint">{t('That code has expired. Make a new one.')}</p>}
          {error && <span className="field-error">{error}</span>}
        </div>
      )}
    </div>
  );
}
