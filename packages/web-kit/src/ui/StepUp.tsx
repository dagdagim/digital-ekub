'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, call, onStepUpRequired } from '../client/api';

export interface StepUpProps {
  children: ReactNode;
  /** API step-up endpoint, e.g. `/api/v1/admin/auth/step-up`. */
  endpoint: string;
  /** Body field the endpoint expects. */
  field: 'totp' | 'pin';
  title: string;
  hint: string;
  label: string;
  /** Called after a successful confirmation (e.g. to refetch the session). */
  onConfirmed?: () => void | Promise<void>;
}

/**
 * Sensitive actions need a fresh confirmation (docs/10 §2). When the API answers
 * STEP_UP_REQUIRED this dialog asks for a 6-digit code, confirms it, and the original call is
 * repeated by the client.
 */
export function StepUpProvider({ children, endpoint, field, title, hint, label, onConfirmed }: StepUpProps) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onStepUpRequired(
      () =>
        new Promise<boolean>((resolve) => {
          resolver.current = resolve;
          setCode('');
          setError(null);
          setOpen(true);
        }),
    );
    return () => onStepUpRequired(null);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const finish = useCallback((ok: boolean) => {
    setOpen(false);
    resolver.current?.(ok);
    resolver.current = null;
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call('POST', endpoint, { body: { [field]: code } });
      await onConfirmed?.();
      finish(true);
    } catch (err) {
      setError(err instanceof ApiError ? (err.problem.detail ?? err.problem.title) : 'Could not confirm');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {children}
      {open && (
        <div className="modal-backdrop" role="presentation">
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stepup-title"
            onSubmit={submit}
          >
            <h2 id="stepup-title">{title}</h2>
            <p className="muted">{hint}</p>
            <label>
              <span>{label}</span>
              <input
                ref={input}
                type={field === 'pin' ? 'password' : 'text'}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete={field === 'pin' ? 'off' : 'one-time-code'}
                pattern="\d{6}"
                required
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="row">
              <button type="submit" className="primary" disabled={busy || code.length !== 6}>
                Confirm
              </button>
              <button type="button" onClick={() => finish(false)} disabled={busy}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
