'use client';

import { useState } from 'react';
import { Icon, Wordmark } from '@digital-ekub/web-kit/ui';
import { Qr } from '@/components/Qr';

type Done = { email: string; totpUri: string; totpSecret: string };

/** Groups the authenticator key in fours so it can be read and typed without mistakes. */
const grouped = (key: string) => key.match(/.{1,4}/g)?.join(' ') ?? key;

/**
 * One-time setup of the first administrator. Works only while the server has a setup code and no
 * administrator exists yet. The password never leaves this form except to the server, which keeps
 * only its hash; the authenticator key is shown here once.
 */
export function SetupForm() {
  const [setupCode, setSetupCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 12) return setError('The password needs at least 12 characters.');
    if (password !== again) return setError('The two passwords are not the same.');
    setBusy(true);
    try {
      const res = await fetch('/bff/auth/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ setupCode: setupCode.trim(), email: email.trim(), password }),
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { detail?: string; title?: string; code?: string };
        setError(
          p.code === 'RATE_LIMITED'
            ? 'Too many tries. Wait an hour and try again.'
            : p.code === 'STAFF_SETUP_CLOSED'
              ? 'Setup is closed: an administrator already exists, or no setup code is set on the server.'
              : (p.detail ?? p.title ?? 'Setup failed'),
        );
        return;
      }
      setPassword('');
      setAgain('');
      setSetupCode('');
      setDone((await res.json()) as Done);
    } catch {
      setError('The admin service is not reachable.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <section className="auth-card staff-login staff-setup">
        <Wordmark href="/login" tag="Staff" />
        <h1>Add the authenticator</h1>
        <p className="lede">
          Account <strong>{done.email}</strong> is ready. Scan this code with an authenticator app (Google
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
        <a className="button primary block setup-go" href="/login">
          Go to sign-in
        </a>
      </section>
    );
  }

  return (
    <form className="auth-card staff-login staff-setup" onSubmit={submit}>
      <Wordmark href="/login" tag="Staff" />
      <h1>First administrator</h1>
      <p className="lede">
        Creates the first super administrator. It works once: after that, new staff are added from inside the
        portal.
      </p>
      <div className="field">
        <div className="field-label">
          <label htmlFor="setup-code">Setup code</label>
        </div>
        <input
          id="setup-code"
          type="password"
          autoComplete="off"
          value={setupCode}
          onChange={(e) => setSetupCode(e.target.value)}
          aria-describedby="setup-code-hint"
          required
          autoFocus
        />
        <span className="hint" id="setup-code-hint">
          The STAFF_SETUP_TOKEN you set on the server.
        </span>
      </div>
      <div className="field">
        <div className="field-label">
          <label htmlFor="setup-email">Work email</label>
        </div>
        <input
          id="setup-email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="field">
        <div className="field-label">
          <label htmlFor="setup-password">Password</label>
        </div>
        <input
          id="setup-password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={256}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby="setup-password-hint"
          required
        />
        <span className="hint" id="setup-password-hint">
          At least 12 characters.
        </span>
      </div>
      <div className="field">
        <div className="field-label">
          <label htmlFor="setup-again">Password again</label>
        </div>
        <input
          id="setup-again"
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          required
        />
      </div>
      {error && (
        <div className="notice bad" role="alert">
          <Icon name="alert" />
          <div>{error}</div>
        </div>
      )}
      <button type="submit" className={`primary ${busy ? 'busy' : ''}`} disabled={busy}>
        {busy ? 'Creating…' : 'Create administrator'}
      </button>
    </form>
  );
}
