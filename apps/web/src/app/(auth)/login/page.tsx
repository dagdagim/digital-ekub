import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthFlow } from '@/components/AuthFlow';

export const metadata: Metadata = { title: 'Sign in' };

export default function Page() {
  return (
    <Suspense>
      <AuthFlow mode="login" />
    </Suspense>
  );
}
