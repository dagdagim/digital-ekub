'use client';

import { useState } from 'react';
import { Icon, Wordmark } from '@digital-ekub/web-kit/ui';
import {
  AuthenticatorKey,
  FormError,
  type KeyAnswer,
  PasswordFields,
  passwordProblem,
  postForm,
} from '@/components/Onboarding';

/**
 * Staff self sign-up. The account is made inactive with no role: it cannot sign in or see
 * anything until the Super administrator approves it and gives it a role.
 */
export function SignupForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<KeyAnswer | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password, again);
    setError(problem);
    if (problem) return;
    setBusy(true);
    const res = await postForm<KeyAnswer>(
      '/bff/auth/signup',
      { email: email.trim(), password },
      {
        CONFLICT: 'There is already an account with this email.',
        STAFF_SIGNUP_FULL: 'Too many sign-ups are waiting. Ask the administrator to look at them first.',
      },
    );
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setPassword('');
    setAgain('');
    setDone(res.data);
  };

  if (done) {
    return (
      <AuthenticatorKey
        done={done}
        after={
          <div className="notice plain" role="note">
            <Icon name="clock" />
            <div>
              Your account now waits for the administrator. You can sign in after they approve it and give you
              a role. Until then it cannot open anything.
            </div>
          </div>
        }
      />
    );
  }

  return (
    <form className="auth-card staff-login staff-setup" onSubmit={submit}>
      <Wordmark href="/login" tag="Staff" />
      <h1>Create a staff account</h1>
      <p className="lede">
        For Digital Ekub staff. Your account cannot open anything until the administrator approves it and
        gives you a role.
      </p>
      <div className="field">
        <div className="field-label">
          <label htmlFor="signup-email">Work email</label>
        </div>
        <input
          id="signup-email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
      </div>
      <PasswordFields
        id="signup"
        password={password}
        again={again}
        onPassword={setPassword}
        onAgain={setAgain}
      />
      <FormError error={error} />
      <button type="submit" className={`primary ${busy ? 'busy' : ''}`} disabled={busy}>
        {busy ? 'Creating…' : 'Create my account'}
      </button>
      <p className="hint staff-foot">
        Already have an account? <a href="/login">Sign in</a>
      </p>
    </form>
  );
}
