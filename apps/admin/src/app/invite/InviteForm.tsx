'use client';

import { useEffect, useState } from 'react';
import { formatDate } from '@digital-ekub/web-kit/format';
import { Wordmark } from '@digital-ekub/web-kit/ui';
import {
  AuthenticatorKey,
  FormError,
  type KeyAnswer,
  PasswordFields,
  passwordProblem,
  postForm,
} from '@/components/Onboarding';

type Preview = { email: string; roleKey: string; roleName: string; expiresAt: string };

const INVALID = {
  STAFF_INVITE_INVALID:
    'This link does not work any more: it was used, cancelled or is too old. Ask for a new one.',
};

/**
 * Opens a one-time staff invitation. The token is after `#` in the link, so it never reaches a
 * server log; this page sends it to the API in a request body.
 */
export function InviteForm() {
  const [token, setToken] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<KeyAnswer | null>(null);

  useEffect(() => {
    const t = window.location.hash.slice(1);
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(t)) {
      setError('This link is not complete. Open the whole link you were sent.');
      return;
    }
    setToken(t);
    void postForm<Preview>('/bff/auth/invitation', { token: t }, INVALID).then((res) =>
      res.ok ? setPreview(res.data) : setError(res.error),
    );
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const problem = passwordProblem(password, again);
    setError(problem);
    if (problem) return;
    setBusy(true);
    const res = await postForm<KeyAnswer>(
      '/bff/auth/invitation/accept',
      { token, password },
      {
        ...INVALID,
        CONFLICT: 'There is already an account with this email.',
      },
    );
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setPassword('');
    setAgain('');
    // The link is used up: take it out of the address bar and history.
    window.history.replaceState(null, '', '/invite');
    setDone(res.data);
  };

  if (done) return <AuthenticatorKey done={done} />;

  return (
    <form className="auth-card staff-login staff-setup" onSubmit={submit}>
      <Wordmark href="/login" tag="Staff" />
      <h1>Join the staff portal</h1>
      {preview ? (
        <>
          <p className="lede">
            You were invited as <strong>{preview.roleName}</strong> with the email{' '}
            <strong>{preview.email}</strong>. Choose your password. The link works until{' '}
            {formatDate(preview.expiresAt)}.
          </p>
          <PasswordFields
            id="invite"
            password={password}
            again={again}
            onPassword={setPassword}
            onAgain={setAgain}
          />
          <FormError error={error} />
          <button type="submit" className={`primary ${busy ? 'busy' : ''}`} disabled={busy}>
            {busy ? 'Creating…' : 'Create my account'}
          </button>
        </>
      ) : (
        <>
          <FormError error={error} />
          {!error && <p className="lede">Checking the link…</p>}
        </>
      )}
    </form>
  );
}
