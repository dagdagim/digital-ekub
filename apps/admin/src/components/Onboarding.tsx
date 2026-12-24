'use client';

import type { ReactNode } from 'react';
import { Icon, Wordmark } from '@digital-ekub/web-kit/ui';
import { Qr } from './Qr';

export type KeyAnswer = { email: string; totpUri: string; totpSecret: string };

/** Groups the authenticator key in fours so it can be read and typed without mistakes. */
export const grouped = (key: string) => key.match(/.{1,4}/g)?.join(' ') ?? key;

/** Sends a signed-out onboarding form; returns the answer or a sentence to show. */
export async function postForm<T>(
  path: string,
  body: Record<string, string>,
  words: Record<string, string> = {},
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
    });
    if (res.ok) return { ok: true, data: (await res.json()) as T };
    const p = (await res.json().catch(() => ({}))) as { detail?: string; title?: string; code?: string };
    const known = p.code ? words[p.code] : undefined;
    return {
      ok: false,
      error:
        known ??
        (p.code === 'RATE_LIMITED'
          ? 'Too many tries. Wait an hour and try again.'
          : (p.detail ?? p.title ?? 'That did not work. Try again.')),
    };
  } catch {
    return { ok: false, error: 'The admin service is not reachable.' };
  }
}

/** Checks the two password boxes; returns what is wrong, or null. */
export const passwordProblem = (password: string, again: string): string | null =>
  password.length < 12
    ? 'The password needs at least 12 characters.'
    : password !== again
      ? 'The two passwords are not the same.'
      : null;

/** The password and its repeat, with the same hints on every onboarding page. */
export function PasswordFields({
  id,
  password,
  again,
  onPassword,
  onAgain,
}: {
  id: string;
  password: string;
  again: string;
  onPassword: (v: string) => void;
  onAgain: (v: string) => void;
}) {
  return (
    <>
      <div className="field">
        <div className="field-label">
          <label htmlFor={`${id}-password`}>Password</label>
        </div>
        <input
          id={`${id}-password`}
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={256}
          value={password}
          onChange={(e) => onPassword(e.target.value)}
          aria-describedby={`${id}-password-hint`}
          required
        />
        <span className="hint" id={`${id}-password-hint`}>
          At least 12 characters. Only you know it.
        </span>
      </div>
      <div className="field">
        <div className="field-label">
          <label htmlFor={`${id}-again`}>Password again</label>
        </div>
        <input
          id={`${id}-again`}
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(e) => onAgain(e.target.value)}
          required
        />
      </div>
    </>
  );
}

export function FormError({ error }: { error: string | null }) {
  return error ? (
    <div className="notice bad" role="alert">
      <Icon name="alert" />
      <div>{error}</div>
    </div>
  ) : null;
}

/** The authenticator step, shown once after an account is made. */
export function AuthenticatorKey({ done, after }: { done: KeyAnswer; after?: ReactNode }) {
  return (
    <section className="auth-card staff-login staff-setup">
      <Wordmark href="/login" tag="Staff" />
      <h1>Add the authenticator</h1>
      <p className="lede">
        Account <strong>{done.email}</strong> is made. Scan this code with an authenticator app (Google
        Authenticator, Microsoft Authenticator or similar). It is shown only this once.
      </p>
      <div className="setup-qr">
        <Qr text={done.totpUri} label="Authenticator QR code" size={220} />
      </div>
      <p className="hint">Cannot scan? Type this key into the app instead:</p>
      <p className="setup-key">{grouped(done.totpSecret)}</p>
      <div className="notice warn" role="note">
        <Icon name="alert" />
        <div>Do not close this page until the app shows a 6-digit code for Digital Ekub Admin.</div>
      </div>
      {after}
      <a className="button primary block setup-go" href="/login">
        Go to sign-in
      </a>
    </section>
  );
}
