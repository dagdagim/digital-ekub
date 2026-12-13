'use client';

import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, call, onStepUpRequired } from '@/lib/client/api';

export interface Me {
  userId: string;
  email: string;
  roles: string[];
  permissions: string[];
  stepUpExpiresAt: string | null;
  sessionExpiresAt: string;
}

const MeContext = createContext<{ me: Me | null; permissions: ReadonlySet<string> }>({
  me: null,
  permissions: new Set(),
});

export function useMe() {
  return useContext(MeContext);
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: (count, err) => count < 1 && !(err instanceof ApiError && err.problem.status < 500),
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <MeProvider>
        <StepUpProvider>{children}</StepUpProvider>
      </MeProvider>
    </QueryClientProvider>
  );
}

function MeProvider({ children }: { children: ReactNode }) {
  const q = useQuery({ queryKey: ['me'], queryFn: () => call<Me>('GET', '/api/v1/admin/auth/me') });
  const me = q.data ?? null;
  const value = { me, permissions: new Set(me?.permissions ?? []) };
  if (q.isPending) return <div className="splash">Loading…</div>;
  if (q.isError) {
    return (
      <div className="splash">
        <p>The admin API is not reachable.</p>
        <button onClick={() => q.refetch()}>Retry</button>
      </div>
    );
  }
  return <MeContext.Provider value={value}>{children}</MeContext.Provider>;
}

/**
 * Sensitive actions need a fresh TOTP confirmation (docs/10 §2). When the API answers
 * STEP_UP_REQUIRED this dialog asks for a code, confirms it, and the original call is repeated.
 */
function StepUpProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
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
      await call('POST', '/api/v1/admin/auth/step-up', { body: { totp: code } });
      await qc.invalidateQueries({ queryKey: ['me'] });
      finish(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.problem.title : 'Could not confirm');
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
            <h2 id="stepup-title">Confirm it is you</h2>
            <p className="muted">This action needs a fresh code from your authenticator app.</p>
            <label>
              Authenticator code
              <input
                ref={input}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                required
              />
            </label>
            {error && <p className="error">{error}</p>}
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
