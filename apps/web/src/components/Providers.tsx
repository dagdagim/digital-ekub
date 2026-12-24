'use client';

import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { ApiError, configureClient } from '@digital-ekub/web-kit/client';
import {
  BrandLoader,
  BrandMark,
  CodeStyleProvider,
  LinksProvider,
  StepUpProvider,
  WordsProvider,
} from '@digital-ekub/web-kit/ui';
import { useT } from '@/i18n/I18n';
import { useApi, type Data } from '@/lib/api';

configureClient({ app: 'web', loginPath: '/login' });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINKS: Record<string, string> = {
  groupId: '/ekubs',
  obligationId: '/contributions',
  payoutId: '/payouts',
  disputeId: '/disputes',
};

function linkFor(field: string, value: string): string | null {
  const base = LINKS[field];
  return base && UUID.test(value) ? `${base}/${encodeURIComponent(value)}` : null;
}

export type Me = Data<'/api/v1/users/me'>;

const MeContext = createContext<Me | null>(null);

/** The signed-in customer (`GET /users/me`), including what they may organise. */
export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error('useMe outside <Providers>');
  return me;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: true,
            retry: (count, err) => count < 1 && !(err instanceof ApiError && err.problem.status < 500),
          },
          // Commands are never retried automatically: a retry is the customer's decision.
          mutations: { retry: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <LinksProvider value={linkFor}>
        <CodeStyleProvider value="words">
          <KitWords>
            <MeProvider>
              <PinStepUp>{children}</PinStepUp>
            </MeProvider>
          </KitWords>
        </CodeStyleProvider>
      </LinksProvider>
    </QueryClientProvider>
  );
}

/** The shared kit (forms, guides, loading and error states) speaks the website's language. */
export function KitWords({ children }: { children: ReactNode }) {
  const t = useT();
  const words = useMemo(() => ({ t }), [t]);
  return <WordsProvider value={words}>{children}</WordsProvider>;
}

/** Locked actions (payout accounts, payout confirmation, session revocation, …) need the PIN again. */
function PinStepUp({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  return (
    <StepUpProvider
      endpoint="/api/v1/auth/step-up"
      field="pin"
      title="Enter your PIN"
      hint="For your safety, confirm this action with your 6-digit PIN."
      label="PIN"
      onConfirmed={() => qc.invalidateQueries({ queryKey: ['/api/v1/users/me'] })}
    >
      {children}
    </StepUpProvider>
  );
}

function MeProvider({ children }: { children: ReactNode }) {
  const q = useApi('/api/v1/users/me');
  if (q.isPending)
    return (
      <div className="splash loading">
        <BrandLoader size="lg" label="Loading Digital Ekub…" />
      </div>
    );
  if (q.isError) {
    return (
      <div className="splash" role="alert">
        <BrandMark />
        <p>We could not reach Digital Ekub. Check your connection and try again.</p>
        <button className="primary" onClick={() => q.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  return <MeContext.Provider value={q.data}>{children}</MeContext.Provider>;
}
