'use client';

import { nextPath } from '@digital-ekub/web-kit/next-path';
import { useState } from 'react';
import { Icon, Wordmark } from '@digital-ekub/web-kit/ui';

/** Staff sign-in. The BFF exchanges the credentials for tokens and keeps them in httpOnly cookies. */
export function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/bff/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, totp }),
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string; code?: string };
        setError(
          p.code === 'RATE_LIMITED'
            ? 'Too many attempts. Wait a moment and try again.'
            : p.code === 'STAFF_PENDING_APPROVAL'
              ? 'Your account is waiting for the administrator to approve it and give you a role.'
              : (p.detail ?? p.title ?? 'Sign-in failed'),
        );
        setPassword('');
        setTotp('');
        return;
      }
      window.location.assign(nextPath(window.location.search, window.location.origin));
    } catch {
      setError('The admin service is not reachable.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="auth-card staff-login" onSubmit={submit}>
      <Wordmark href="/login" tag="Staff" />
      <h1>Staff sign-in</h1>
      <p className="lede">Every action in this portal is recorded in the audit log under your name.</p>
      <div className="field">
        <div className="field-label">
          <label htmlFor="staff-email">Work email</label>
        </div>
        <input
          id="staff-email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
      </div>
      <div className="field">
        <div className="field-label">
          <label htmlFor="staff-password">Password</label>
        </div>
        <input
          id="staff-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      <div className="field">
        <div className="field-label">
          <label htmlFor="staff-totp">Authenticator code</label>
        </div>
        <input
          id="staff-totp"
          className="code-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          value={totp}
          onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
          aria-describedby="staff-totp-hint"
          required
        />
        <span className="hint" id="staff-totp-hint">
          The 6-digit code from your authenticator app.
        </span>
      </div>
      {error && (
        <div className="notice bad" role="alert">
          <Icon name="alert" />
          <div>{error}</div>
        </div>
      )}
      <button type="submit" className={`primary ${busy ? 'busy' : ''}`} disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
      <p className="hint staff-foot">
        <Icon name="lock" /> Internal system. Access is limited to Digital Ekub staff.
      </p>
      <p className="hint staff-foot">
        New staff member? <a href="/signup">Create an account</a>
      </p>
    </form>
  );
}
