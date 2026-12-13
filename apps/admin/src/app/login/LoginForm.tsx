'use client';

import { useState } from 'react';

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
            : (p.detail ?? p.title ?? 'Sign-in failed'),
        );
        setPassword('');
        setTotp('');
        return;
      }
      const next = new URLSearchParams(window.location.search).get('next');
      // Only same-site paths: never follow an absolute or protocol-relative URL.
      window.location.assign(next && /^\/(?![/\\])[^\\]*$/.test(next) ? next : '/');
    } catch {
      setError('The admin service is not reachable.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="login-card" onSubmit={submit}>
      <h1>
        Digital Ekub <span>admin</span>
      </h1>
      <p className="muted">Staff sign-in. Every action is recorded in the audit log.</p>
      <label>
        <span>Work email</span>
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </label>
      <label>
        <span>Password</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      <label>
        <span>Authenticator code</span>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          value={totp}
          onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
          required
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
