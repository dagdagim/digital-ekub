'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { z } from 'zod';
import { fieldErrors, loginForm, newPinForm, otp, phone, registerForm, resetPinForm } from '@/lib/schemas';

type Mode = 'login' | 'register' | 'reset';
type Step = 'start' | 'otp' | 'pin' | 'done';

interface Problem {
  code?: string;
  title?: string;
  detail?: string;
}

/** Calls a BFF sign-in step. Tokens never reach this page; the BFF keeps them in cookies. */
async function step(name: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(`/bff/auth/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = {};
  }
  return { status: res.status, data };
}

const MESSAGES: Record<string, string> = {
  RATE_LIMITED: 'Too many attempts. Wait a few minutes and try again.',
  UPSTREAM_UNAVAILABLE: 'Digital Ekub is not reachable. Check your connection.',
  CONTINUATION_TOKEN_INVALID: 'This step expired. Please start again.',
};

function message(p: Problem): string {
  return (p.code && MESSAGES[p.code]) || p.detail || p.title || 'Something went wrong';
}

/** Only same-site paths after sign-in: never an absolute or protocol-relative URL. */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && /^\/(?![/\\])[^\\]*$/.test(next) ? next : '/';
}

/**
 * Sign-in (phone + PIN; a new browser also confirms an SMS code), registration (phone → SMS
 * code → PIN) and PIN reset (phone → SMS code → new PIN), docs/10 §2.
 */
export function AuthFlow({ mode }: { mode: Mode }) {
  const [current, setCurrent] = useState<Step>('start');
  const [values, setValues] = useState<Record<string, string | boolean>>({ locale: 'am' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: string, v: string | boolean) => setValues((s) => ({ ...s, [k]: v }));
  const fail = (p: Problem) => setErrors({ form: message(p) });

  function parse<S extends z.ZodType>(schema: S): z.infer<S> | null {
    const r = schema.safeParse(values);
    if (!r.success) {
      setErrors(fieldErrors(r.error));
      return null;
    }
    setErrors({});
    return r.data;
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      fail({ code: 'UPSTREAM_UNAVAILABLE' });
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    run(async () => {
      if (mode === 'login') {
        const v = parse(loginForm);
        if (!v) return;
        const r = await step('login', v);
        if (r.status === 200) return window.location.assign(nextPath());
        if (r.status === 202) {
          setChallenge(String(r.data.challengeId));
          return setCurrent('otp');
        }
        set('pin', '');
        return fail(r.data);
      }
      if (mode === 'register') {
        const v = parse(registerForm);
        if (!v) return;
        const r = await step('register', v);
        if (r.status !== 202) return fail(r.data);
        setChallenge(String(r.data.challengeId));
        return setCurrent('otp');
      }
      const p = phone.safeParse(values.phone);
      if (!p.success) return setErrors({ phone: p.error.issues[0]?.message ?? 'Invalid phone' });
      const r = await step('pin-reset', { phone: p.data });
      if (r.status !== 202) return fail(r.data);
      setChallenge(String(r.data.challengeId));
      setCurrent('otp');
    });

  const verify = () =>
    run(async () => {
      const c = otp.safeParse(values.code);
      if (!c.success) return setErrors({ code: c.error.issues[0]?.message ?? 'Invalid code' });
      const r = await step('verify', { challengeId: challenge, code: c.data });
      set('code', '');
      if (r.status !== 200) return fail(r.data);
      if (r.data.ok) return window.location.assign(nextPath());
      setCurrent('pin');
    });

  const finish = () =>
    run(async () => {
      if (mode === 'register') {
        const v = parse(newPinForm);
        if (!v) return;
        const r = await step('complete-registration', { pin: v.pin, acceptTerms: v.acceptTerms });
        if (r.status !== 200) return fail(r.data);
        return window.location.assign('/');
      }
      const v = parse(resetPinForm);
      if (!v) return;
      const r = await step('complete-pin-reset', { pin: v.pin });
      if (r.status !== 204) return fail(r.data);
      setCurrent('done');
    });

  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>
      <span>{label}</span>
      <input
        name={name}
        value={typeof values[name] === 'string' ? (values[name] as string) : ''}
        onChange={(e) =>
          set(name, props.inputMode === 'numeric' ? e.target.value.replace(/\D/g, '') : e.target.value)
        }
        aria-invalid={errors[name] ? true : undefined}
        {...props}
      />
      {errors[name] && <span className="hint error-text">{errors[name]}</span>}
    </label>
  );

  const title = mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create your account' : 'Reset your PIN';

  return (
    <form
      className="login-card"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (current === 'start') start();
        else if (current === 'otp') verify();
        else if (current === 'pin') finish();
      }}
    >
      <h1>Digital Ekub</h1>
      <h2>{title}</h2>

      {current === 'start' && (
        <>
          {field('phone', 'Phone number', {
            inputMode: 'tel',
            autoComplete: 'tel',
            placeholder: '0911 234 567',
          })}
          {mode === 'login' &&
            field('pin', 'PIN', {
              type: 'password',
              inputMode: 'numeric',
              maxLength: 6,
              autoComplete: 'current-password',
            })}
          {mode === 'register' && (
            <label>
              <span>Language</span>
              <select value={String(values.locale)} onChange={(e) => set('locale', e.target.value)}>
                <option value="am">አማርኛ</option>
                <option value="en">English</option>
              </select>
            </label>
          )}
        </>
      )}

      {current === 'otp' && (
        <>
          <p className="muted">
            {mode === 'login'
              ? 'This browser is new to your account. We sent a 6-digit code by SMS.'
              : 'We sent a 6-digit code by SMS.'}
          </p>
          {field('code', 'SMS code', {
            inputMode: 'numeric',
            maxLength: 6,
            autoComplete: 'one-time-code',
            autoFocus: true,
          })}
        </>
      )}

      {current === 'pin' && (
        <>
          {field('pin', mode === 'register' ? 'Choose a 6-digit PIN' : 'New 6-digit PIN', {
            type: 'password',
            inputMode: 'numeric',
            maxLength: 6,
            autoComplete: 'new-password',
          })}
          {field('confirm', 'Repeat the PIN', {
            type: 'password',
            inputMode: 'numeric',
            maxLength: 6,
            autoComplete: 'new-password',
          })}
          {mode === 'register' && (
            <label className="check">
              <input
                type="checkbox"
                checked={values.acceptTerms === true}
                onChange={(e) => set('acceptTerms', e.target.checked)}
              />
              <span>I accept the terms of service and the privacy notice</span>
            </label>
          )}
          {errors.acceptTerms && <span className="hint error-text">{errors.acceptTerms}</span>}
        </>
      )}

      {current === 'done' && (
        <p className="success" role="status">
          Your PIN was changed. <Link href="/login">Sign in</Link> with the new PIN.
        </p>
      )}

      {errors.form && (
        <p className="error" role="alert">
          {errors.form}
        </p>
      )}

      {current !== 'done' && (
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Please wait…' : current === 'otp' ? 'Verify' : current === 'pin' ? 'Save PIN' : title}
        </button>
      )}

      <p className="auth-steps muted">
        {mode !== 'login' && <Link href="/login">Sign in</Link>}
        {mode !== 'register' && (
          <>
            {mode !== 'login' && ' · '}
            <Link href="/register">Create an account</Link>
          </>
        )}
        {mode !== 'reset' && (
          <>
            {' · '}
            <Link href="/reset-pin">Forgot your PIN?</Link>
          </>
        )}
      </p>
    </form>
  );
}
