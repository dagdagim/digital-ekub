'use client';

import { useEffect, useRef, useState } from 'react';
import { Notice } from '@digital-ekub/web-kit/ui';
import { sha256Hex, UPLOAD_MAX_BYTES } from '@/lib/upload';

interface Handoff {
  id: string;
  status: string;
  files: Record<string, string>;
  missing: string[];
  deviceKey?: string;
}

interface Problem {
  code?: string;
  detail?: string;
  title?: string;
}

/** The front of the ID is sent as the document it is; a card also needs its back. */
const FRONTS = [
  ['FAYDA_NATIONAL_ID', 'Fayda national ID'],
  ['PASSPORT', 'Passport'],
] as const;
const CARDS = new Set(['FAYDA_NATIONAL_ID', 'KEBELE_ID', 'DRIVING_LICENSE']);

const STEPS: Record<string, { label: string; hint: string; face: boolean }> = {
  FRONT: { label: 'Front of the ID', hint: 'All of the card in the photo, nothing covered.', face: false },
  ID_BACK: { label: 'Back of the ID', hint: 'Turn the card over.', face: false },
  SELFIE: { label: 'Your face, looking straight', hint: 'Good light, no hat or dark glasses.', face: true },
  SELFIE_LEFT: { label: 'Your face, turned to the left', hint: 'Turn your head a little.', face: true },
  SELFIE_RIGHT: { label: 'Your face, turned to the right', hint: 'Turn your head a little.', face: true },
};

async function post<T>(path: string, body: unknown, key?: string): Promise<T> {
  const res = await fetch(`/bff/handoff/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key ? { 'x-handoff-key': key } : {}) },
    body: JSON.stringify(body ?? {}),
    credentials: 'omit',
  });
  const data = (await res.json().catch(() => ({}))) as T & Problem;
  if (!res.ok)
    throw Object.assign(new Error(data.detail ?? data.title ?? 'It did not work'), { code: data.code });
  return data;
}

/**
 * The phone side of the ID-photo handoff: connect with the code from the QR, take each photo the
 * computer still needs, and finish. Photos go straight to storage, as from the computer.
 */
export function PhoneCamera({ token }: { token: string }) {
  const [h, setH] = useState<Handoff | null>(null);
  const [key, setKey] = useState<string>('');
  const [front, setFront] = useState<string>('FAYDA_NATIONAL_ID');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    token ? null : 'This link is not complete. Scan the code again.',
  );
  const [done, setDone] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    post<Handoff>('connect', { token })
      .then((res) => {
        setH(res);
        setKey(res.deviceKey ?? '');
        // The code works once; keep it out of the address bar and history.
        window.history.replaceState(null, '', '/k/used');
      })
      .catch(() => setError('This code has expired or was already used. Make a new one on your computer.'));
  }, [token]);

  if (error) {
    return (
      <Notice tone="bad" role="alert" title="Cannot continue">
        {error}
      </Notice>
    );
  }
  if (!h) return <p className="muted">Connecting…</p>;
  if (done) {
    return (
      <Notice tone="good" role="status" title="All photos are in">
        Go back to your computer. Your photos are there: check them and press Send.
      </Notice>
    );
  }

  const takenFront = Object.keys(h.files).find((t) => FRONTS.some(([f]) => f === t) || CARDS.has(t));
  const frontType = takenFront ?? front;
  const steps = [
    'FRONT',
    ...(CARDS.has(frontType) ? ['ID_BACK'] : []),
    'SELFIE',
    'SELFIE_LEFT',
    'SELFIE_RIGHT',
  ];
  const isDone = (step: string) => (step === 'FRONT' ? Boolean(takenFront) : Boolean(h.files[step]));

  const upload = async (step: string, file: File | undefined) => {
    if (!file) return;
    setStepError(null);
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setStepError('Take a photo (JPEG or PNG).');
      return;
    }
    if (file.size > UPLOAD_MAX_BYTES) {
      setStepError('This photo is too large. Take it again.');
      return;
    }
    const type = step === 'FRONT' ? frontType : step;
    setBusy(step);
    try {
      const sha256 = await sha256Hex(file);
      const intent = await post<{ fileId: string; uploadUrl: string; uploadHeaders: Record<string, string> }>(
        `${h.id}/upload-intents`,
        { type, contentType: file.type, sizeBytes: file.size, sha256 },
        key,
      );
      const headers = Object.fromEntries(
        Object.entries(intent.uploadHeaders).filter(([k]) => k.toLowerCase() !== 'content-length'),
      );
      const put = await fetch(intent.uploadUrl, { method: 'PUT', headers, body: file, credentials: 'omit' });
      if (!put.ok) throw new Error('The photo did not upload. Check your connection and try again.');
      setH(await post<Handoff>(`${h.id}/photos`, { type, fileId: intent.fileId }, key));
    } catch (e) {
      setStepError(e instanceof Error ? e.message : 'It did not work. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const finish = async () => {
    setBusy('finish');
    setStepError(null);
    try {
      await post(`${h.id}/complete`, {}, key);
      setDone(true);
    } catch (e) {
      setStepError(e instanceof Error ? e.message : 'Some photos are still missing.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="phone-camera">
      <h1>Take your ID photos</h1>
      <p className="muted">
        Your computer is waiting for these. They go only to Digital Ekub&apos;s ID check.
      </p>
      {!takenFront && (
        <fieldset className="choice">
          <legend>Which ID do you have?</legend>
          <div className="choice-row">
            {FRONTS.map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="front"
                  value={value}
                  checked={front === value}
                  onChange={() => setFront(value)}
                />
                <span>
                  <strong>{label}</strong>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {stepError && (
        <Notice tone="bad" role="alert">
          {stepError}
        </Notice>
      )}
      <ol className="photo-steps">
        {steps.map((step) => {
          const s = STEPS[step]!;
          const ok = isDone(step);
          return (
            <li key={step} className={ok ? 'done' : ''}>
              <span>
                <strong>{s.label}</strong>
                <small>{ok ? 'Done' : s.hint}</small>
              </span>
              <label className={`button ${ok ? '' : 'primary'} ${busy === step ? 'busy' : ''}`}>
                {ok ? 'Take again' : 'Take photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  capture={s.face ? 'user' : 'environment'}
                  className="sr-only"
                  disabled={busy !== null}
                  onChange={(e) => void upload(step, e.target.files?.[0])}
                />
              </label>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className={`primary ${busy === 'finish' ? 'busy' : ''}`}
        disabled={h.missing.length > 0 || busy !== null}
        onClick={() => void finish()}
      >
        I have taken them all
      </button>
    </div>
  );
}
