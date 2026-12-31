'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ApiError, call } from '@digital-ekub/web-kit/client';
import { formatDay } from '@/components/ekub';
import { Card, Notice } from '@/components/ui';
import { errorText, useApi, useCommand, type Data } from '@/lib/api';
import { uploadFile } from '@/lib/upload';
import { useT } from '@/i18n/I18n';
import { downloadFrom } from '@/lib/download';
import { DOC_LABELS } from '@/lib/kyc-check';

type Group = Data<'/api/v1/ekubs/{id}'>;
const agreementHash = (g: Group) => (g.rules.agreement as { hash?: string }).hash ?? '';

/** Long enough to be a mark someone made on purpose, not a stray tap (in canvas pixels). */
export const MIN_INK = 60;

/**
 * Confirming a place. Plain confirming when the platform allows it; when it asks for a signature
 * (SIGNATURE_REQUIRED), or the member prefers it, the signing steps open instead.
 */
export function ConfirmPlace({ g, primary, label }: { g: Group; primary: boolean; label: string }) {
  const t = useT();
  const [signing, setSigning] = useState(false);
  // Signed before and asked again: say why. The same rules → only their place moved, so a
  // plain confirm keeps the signature; older rules → the rules changed, so they sign again.
  const signatures = useApi('/api/v1/ekubs/{id}/signatures', { params: { id: g.id } });
  const mine = (signatures.data ?? []).filter((s) => s.membershipId === g.myMembership?.id);
  const signedThese = mine.some((s) => s.agreementHash === agreementHash(g));
  const signedOlder = !signedThese && mine.length > 0;
  const confirm = useCommand('post', '/api/v1/ekubs/{id}/members/me/confirm', {
    onError: (e) => {
      if (e instanceof ApiError && e.problem.code === 'SIGNATURE_REQUIRED') setSigning(true);
    },
  });
  if (signing)
    return (
      <div className="stack tight">
        {signedOlder && (
          <Notice tone="warn">{t('The rules changed after you signed. Read them and sign again.')}</Notice>
        )}
        <SignAgreement g={g} onClose={() => setSigning(false)} />
      </div>
    );
  if (confirm.isSuccess) {
    return (
      <Notice tone="good" role="status">
        {t('Your place is confirmed.')}
      </Notice>
    );
  }
  const err = confirm.error;
  return (
    <div className="stack tight">
      {signedThese && (
        <Notice tone="info">
          {t(
            'Your place in the payout order changed after you signed. Check it and confirm your place again. You do not need to sign again.',
          )}
        </Notice>
      )}
      {signedOlder && (
        <Notice tone="warn">{t('The rules changed after you signed. Read them and sign again.')}</Notice>
      )}
      <button
        type="button"
        className={`${primary ? 'primary' : ''} ${confirm.isPending ? 'busy' : ''}`}
        disabled={confirm.isPending}
        onClick={() => confirm.mutate({ params: { id: g.id }, body: { agreementHash: agreementHash(g) } })}
      >
        {label}
      </button>
      {!signedThese && (
        <button type="button" className="link" onClick={() => setSigning(true)}>
          {t('Sign the agreement instead')}
        </button>
      )}
      {err && !(err instanceof ApiError && err.problem.code === 'SIGNATURE_REQUIRED') && (
        <Notice tone="bad" role="alert">
          {errorText(err)}
        </Notice>
      )}
    </div>
  );
}

type Step = 'draw' | 'code' | 'done';

/** Sign the Ekub's agreement: draw a signature, then type the code sent by SMS. */
export function SignAgreement({ g, onClose }: { g: Group; onClose: () => void }) {
  const t = useT();
  const [step, setStep] = useState<Step>('draw');
  const [png, setPng] = useState<Blob | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<{ id: string; resendAt: number } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sign = useCommand('post', '/api/v1/ekubs/{id}/members/me/sign', {
    onSuccess: () => setStep('done'),
    onError: (e) => {
      // The agreement changed while they were signing: read the new one first.
      if (e instanceof ApiError && e.problem.code === 'AGREEMENT_HASH_MISMATCH') onClose();
    },
  });

  const sendCode = async () => {
    setBusy(true);
    setError(null);
    try {
      let id = fileId;
      if (!id) {
        if (!png) return;
        const file = new File([png], 'signature.png', { type: 'image/png' });
        id = (await uploadFile(file, 'SIGNATURE')).id;
        setFileId(id);
      }
      const c = await call<ChallengeLike>(
        'POST',
        `/api/v1/ekubs/${encodeURIComponent(g.id)}/members/me/signature-code`,
      );
      setChallenge({ id: c.challengeId, resendAt: Date.parse(c.resendAvailableAt) });
      setStep('code');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'done') {
    return (
      <Notice tone="good" role="status" title={t('Signed')}>
        {t('Your place is confirmed. The signed copy is under Rules, ready to download in a moment.')}
      </Notice>
    );
  }

  return (
    <div className="sign-flow">
      <h3>{t('Sign the agreement')}</h3>
      {step === 'draw' ? (
        <>
          <p className="hint">
            {t(
              'Sign with your finger or mouse, the way you sign on paper. Then we send a code to your phone to make sure it is you.',
            )}
          </p>
          <SignaturePad
            onChange={(b) => {
              setPng(b);
              setFileId(null);
            }}
          />
          <div className="form-actions">
            <button
              type="button"
              className={`primary ${busy ? 'busy' : ''}`}
              disabled={!png || busy}
              onClick={() => void sendCode()}
            >
              {t('Send me the code')}
            </button>
            <button type="button" onClick={onClose}>
              {t('Not now')}
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!challenge || !fileId || !/^\d{6}$/.test(code)) return;
            sign.mutate({
              params: { id: g.id },
              body: {
                agreementHash: agreementHash(g),
                signatureFileId: fileId,
                challengeId: challenge.id,
                code,
              },
            });
          }}
        >
          <div className="field">
            <label htmlFor="sign-code">{t('The 6-digit code we sent to your phone')}</label>
            <input
              id="sign-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          {sign.error && (
            <Notice tone="bad" role="alert">
              {errorText(sign.error)}
            </Notice>
          )}
          <div className="form-actions">
            <button
              type="submit"
              className={`primary ${sign.isPending ? 'busy' : ''}`}
              disabled={code.length !== 6 || sign.isPending}
            >
              {t('Sign and confirm my place')}
            </button>
            <ResendCode at={challenge?.resendAt ?? 0} busy={busy} onResend={() => void sendCode()} />
          </div>
        </form>
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

interface ChallengeLike {
  challengeId: string;
  resendAvailableAt: string;
}

function ResendCode({ at, busy, onResend }: { at: number; busy: boolean; onResend: () => void }) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (now >= at) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [now, at]);
  const wait = Math.ceil((at - now) / 1000);
  return (
    <button type="button" disabled={wait > 0 || busy} onClick={onResend}>
      {wait > 0 ? t('Send again in {n} s', { n: wait }) : t('Send the code again')}
    </button>
  );
}

/** A box to sign in with a finger, pen or mouse. Reports the drawing as a PNG, or null when empty. */
export function SignaturePad({ onChange }: { onChange: (png: Blob | null) => void }) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const ink = useRef(0);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(c.clientWidth * scale);
    c.height = Math.round(c.clientHeight * scale);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(scale, scale);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#16181d';
  }, []);

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const finish = () => {
    if (!last.current) return;
    last.current = null;
    if (ink.current < MIN_INK) return;
    setEmpty(false);
    canvas.current?.toBlob((b) => onChange(b), 'image/png');
  };
  const clear = () => {
    const c = canvas.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    ink.current = 0;
    setEmpty(true);
    onChange(null);
  };

  return (
    <div className="signature-pad">
      <canvas
        ref={canvas}
        role="img"
        aria-label={empty ? t('Empty signature box') : t('Your signature')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = point(e);
        }}
        onPointerMove={(e) => {
          const from = last.current;
          const ctx = canvas.current?.getContext('2d');
          if (!from || !ctx) return;
          const to = point(e);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
          ink.current += Math.hypot(to.x - from.x, to.y - from.y);
          last.current = to;
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
      />
      <div className="signature-line">
        <span>{t('Sign above the line')}</span>
        <button type="button" className="link" onClick={clear} disabled={empty}>
          {t('Clear')}
        </button>
      </div>
    </div>
  );
}

/** The signed copies of the agreement: the member's own, or everyone's for the organizer. */
const idName = (type: string | null | undefined) => (type ? DOC_LABELS[type] : undefined);

export function SignedCopies({ id }: { id: string }) {
  const t = useT();
  const q = useApi('/api/v1/ekubs/{id}/signatures', { params: { id } });
  const [error, setError] = useState<string | null>(null);
  const list = q.data ?? [];
  if (!list.length) return null;
  const open = async (signatureId: string) => {
    setError(null);
    try {
      const { url } = await call<{ url: string }>(
        'GET',
        `/api/v1/ekubs/${encodeURIComponent(id)}/signatures/${encodeURIComponent(signatureId)}/document-url`,
      );
      downloadFrom(url, 'signed-agreement.pdf');
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <Card title={t('Signed agreements')}>
      <ul className="signed-list">
        {list.map((s) => (
          <li key={s.id}>
            <span>
              <strong>{s.signerName}</strong> {t('signed on {date}', { date: formatDay(s.signedAt) })}
              {idName(s.idDocumentType) && (
                <span className="hint"> · {t('ID: {id}', { id: t(idName(s.idDocumentType) ?? '') })}</span>
              )}
            </span>
            {s.documentReady ? (
              <button type="button" className="link" onClick={() => void open(s.id)}>
                {t('Download the signed copy (PDF)')}
              </button>
            ) : (
              <span className="hint">{t('The signed copy is being made.')}</span>
            )}
          </li>
        ))}
      </ul>
      {error && <span className="field-error">{error}</span>}
    </Card>
  );
}
