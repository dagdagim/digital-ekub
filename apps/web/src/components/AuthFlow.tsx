'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { nextPath } from '@digital-ekub/web-kit/next-path';
import { useState } from 'react';
import type { z } from 'zod';
import { Icon, Wordmark } from '@digital-ekub/web-kit/ui';
import {
  fieldErrors,
  loginForm,
  newPinForm,
  otp,
  phone,
  pin,
  registerForm,
  resetPinForm,
} from '@/lib/schemas';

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

/**
 * Sign-in (phone + PIN; a new browser also confirms an SMS code), registration (phone → SMS
 * code → PIN) and PIN reset (phone → SMS code → new PIN), docs/10 §2.
 */
export function AuthFlow({ mode }: { mode: Mode }) {
  // Where to go afterwards (?next=, e.g. a friend's Ekub link) is kept between sign-in and sign-up.
  const next = useSearchParams().get('next');
  const keep = next ? `?next=${encodeURIComponent(next)}` : '';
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
        if (r.status === 200)
          return window.location.assign(nextPath(window.location.search, window.location.origin));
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
      if (r.data.ok) return window.location.assign(nextPath(window.location.search, window.location.origin));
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

  /** Checks one field when the customer leaves it, so mistakes show before submitting. */
  const check = (name: string) => {
    const v = values[name];
    if (typeof v !== 'string' || v === '') return;
    const schema = name === 'phone' ? phone : name === 'code' ? otp : name === 'pin' ? pin : null;
    if (name === 'confirm') {
      if (v !== values.pin) setErrors((s) => ({ ...s, confirm: 'The PINs do not match' }));
      return;
    }
    const r = schema?.safeParse(v);
    if (r && !r.success) setErrors((s) => ({ ...s, [name]: r.error.issues[0]?.message ?? 'Check this' }));
  };

  const field = (
    name: string,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    hint?: string,
  ) => {
    const id = `auth-${name}`;
    const err = errors[name];
    const describedBy = [hint ? `${id}-hint` : '', err ? `${id}-err` : ''].filter(Boolean).join(' ');
    return (
      <div className="field">
        <div className="field-label">
          <label htmlFor={id}>{label}</label>
        </div>
        <input
          id={id}
          name={name}
          value={typeof values[name] === 'string' ? (values[name] as string) : ''}
          onChange={(e) => {
            set(name, props.inputMode === 'numeric' ? e.target.value.replace(/\D/g, '') : e.target.value);
            if (errors[name])
              setErrors((s) => {
                const next = { ...s };
                delete next[name];
                return next;
              });
          }}
          onBlur={() => check(name)}
          aria-invalid={err ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...props}
        />
        {hint && !err && (
          <span className="hint" id={`${id}-hint`}>
            {hint}
          </span>
        )}
        {err && (
          <span className="field-error" id={`${id}-err`}>
            {err}
          </span>
        )}
      </div>
    );
  };

  const title =
    mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : 'Reset your PIN';
  const lede =
    mode === 'login'
      ? 'Sign in with your phone number and 6-digit PIN.'
      : mode === 'register'
        ? 'Join an Ekub or start your own. It takes a minute.'
        : 'We will send a code to your phone, then you choose a new PIN.';
  const stepNumber = current === 'start' ? 1 : current === 'otp' ? 2 : 3;
  const submitText =
    current === 'otp'
      ? 'Verify'
      : current === 'pin'
        ? 'Save PIN'
        : mode === 'login'
          ? 'Sign in'
          : mode === 'register'
            ? 'Create account'
            : 'Send code';

  return (
    <form
      className="auth-card"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (current === 'start') start();
        else if (current === 'otp') verify();
        else if (current === 'pin') finish();
      }}
    >
      <div className="auth-card-brand">
        <Wordmark href="/login" />
      </div>
      {mode !== 'login' && current !== 'done' && (
        <p className="eyebrow auth-progress">
          Step {stepNumber} of 3 · {current === 'start' ? 'Phone' : current === 'otp' ? 'SMS code' : 'PIN'}
        </p>
      )}
      <h1>{current === 'done' ? 'PIN changed' : title}</h1>
      {current === 'start' && <p className="lede">{lede}</p>}

      {current === 'start' && (
        <>
          {field(
            'phone',
            'Phone number',
            { inputMode: 'tel', autoComplete: 'tel', placeholder: '0911 234 567', autoFocus: true },
            mode === 'login' ? undefined : 'We send a one-time code to this number.',
          )}
          {mode === 'login' &&
            field('pin', 'PIN', {
              type: 'password',
              inputMode: 'numeric',
              maxLength: 6,
              autoComplete: 'current-password',
              className: 'code-input',
            })}
          {mode === 'register' && (
            <div className="field">
              <div className="field-label">
                <label htmlFor="auth-locale">Language</label>
              </div>
              <select
                id="auth-locale"
                value={String(values.locale)}
                onChange={(e) => set('locale', e.target.value)}
              >
                <option value="am">አማርኛ</option>
                <option value="en">English</option>
              </select>
            </div>
          )}
        </>
      )}

      {current === 'otp' && (
        <>
          <p className="lede">
            {mode === 'login'
              ? 'This browser is new to your account. We sent a 6-digit code by SMS.'
              : 'We sent a 6-digit code by SMS. It is valid for a few minutes.'}
          </p>
          {field('code', 'SMS code', {
            inputMode: 'numeric',
            maxLength: 6,
            autoComplete: 'one-time-code',
            autoFocus: true,
            className: 'code-input',
          })}
        </>
      )}

      {current === 'pin' && (
        <>
          <p className="lede">
            Six digits, no repeated or sequential numbers. You use it to sign in and confirm payments.
          </p>
          {field('pin', mode === 'register' ? 'Choose a 6-digit PIN' : 'New 6-digit PIN', {
            type: 'password',
            inputMode: 'numeric',
            maxLength: 6,
            autoComplete: 'new-password',
            autoFocus: true,
            className: 'code-input',
          })}
          {field('confirm', 'Repeat the PIN', {
            type: 'password',
            inputMode: 'numeric',
            maxLength: 6,
            autoComplete: 'new-password',
            className: 'code-input',
          })}
          {mode === 'register' && (
            <div className="field">
              <label className="check" htmlFor="auth-terms">
                <input
                  id="auth-terms"
                  type="checkbox"
                  checked={values.acceptTerms === true}
                  aria-invalid={errors.acceptTerms ? true : undefined}
                  onChange={(e) => set('acceptTerms', e.target.checked)}
                />
                <span>I accept the terms of service and the privacy notice</span>
              </label>
              {errors.acceptTerms && <span className="field-error">{errors.acceptTerms}</span>}
            </div>
          )}
        </>
      )}

      {current === 'done' && (
        <div className="notice good" role="status">
          <Icon name="checkCircle" />
          <div>
            Your PIN was changed. <Link href="/login">Sign in</Link> with the new PIN.
          </div>
        </div>
      )}

      {errors.form && (
        <div className="notice bad" role="alert">
          <Icon name="alert" />
          <div>{errors.form}</div>
        </div>
      )}

      {current !== 'done' && (
        <button type="submit" className={`primary ${busy ? 'busy' : ''}`} disabled={busy}>
          {busy ? 'Please wait…' : submitText}
        </button>
      )}

      <div className="auth-links">
        {mode === 'login' && (
          <>
            <span>
              New here? <Link href={`/register${keep}`}>Create an account</Link>
            </span>
            <Link href="/reset-pin">Forgot your PIN?</Link>
          </>
        )}
        {mode === 'register' && (
          <span>
            Already have an account? <Link href={`/login${keep}`}>Sign in</Link>
          </span>
        )}
        {mode === 'reset' && (
          <span>
            Remembered it? <Link href="/login">Sign in</Link>
          </span>
        )}
      </div>
    </form>
  );
}
