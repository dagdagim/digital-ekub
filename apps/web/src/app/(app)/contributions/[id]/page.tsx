'use client';

import { useParams } from 'next/navigation';
import { RoundView } from '@/components/RoundPayment';
import { Async } from '@/components/ui';
import { useApi } from '@/lib/api';

/** One payment: how much, by when, and paying it or saying how it was paid. */
export default function Contribution() {
  const { id } = useParams<{ id: string }>();
  const q = useApi(
    '/api/v1/contributions/{id}',
    { params: { id } },
    {
      // While a provider payment is in flight, follow it until it settles or fails.
      refetchInterval: (query) => (query.state.data?.status === 'PROCESSING' ? 4000 : false),
    },
  );
  return (
    <div className="narrow-page">
      <Async q={q} lines={6}>
        {(c) => <RoundView c={c} id={id} />}
      </Async>
    </div>
  );
}
