'use client';

import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { ApiError, call, configureClient } from '@digital-ekub/web-kit/client';
import { BrandMark, LinksProvider, StepUpProvider } from '@digital-ekub/web-kit/ui';
import { ID_LINKS, section } from '@/lib/sections';

configureClient({ app: 'admin', loginPath: '/login' });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id fields link to the detail page of the section that owns them. */
function linkFor(field: string, value: string): string | null {
  const target = ID_LINKS[field];
  if (!target || !section(target)?.detail) return null;
  if (!UUID.test(value) && target !== 'journal') return null;
  return `/${target}/${encodeURIComponent(value)}`;
}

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
      <LinksProvider value={linkFor}>
        <MeProvider>
          <StaffStepUp>{children}</StaffStepUp>
        </MeProvider>
      </LinksProvider>
    </QueryClientProvider>
  );
}

function StaffStepUp({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  return (
    <StepUpProvider
      endpoint="/api/v1/admin/auth/step-up"
      field="totp"
      title="Confirm it is you"
      hint="This action needs a fresh code from your authenticator app."
      label="Authenticator code"
      onConfirmed={() => qc.invalidateQueries({ queryKey: ['me'] })}
    >
      {children}
    </StepUpProvider>
  );
}

function MeProvider({ children }: { children: ReactNode }) {
  const q = useQuery({ queryKey: ['me'], queryFn: () => call<Me>('GET', '/api/v1/admin/auth/me') });
  const me = q.data ?? null;
  const value = { me, permissions: new Set(me?.permissions ?? []) };
  if (q.isPending)
    return (
      <div className="splash loading" role="status">
        <BrandMark />
        <span className="sr-only">Loading…</span>
      </div>
    );
  if (q.isError) {
    return (
      <div className="splash" role="alert">
        <BrandMark />
        <p>The admin API is not reachable.</p>
        <button className="primary" onClick={() => q.refetch()}>
          Retry
        </button>
      </div>
    );
  }
  return <MeContext.Provider value={value}>{children}</MeContext.Provider>;
}
