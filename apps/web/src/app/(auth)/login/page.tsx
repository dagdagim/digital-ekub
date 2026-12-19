import type { Metadata } from 'next';
import { AuthFlow } from '@/components/AuthFlow';

export const metadata: Metadata = { title: 'Sign in' };

export default function Page() {
  return <AuthFlow mode="login" />;
}
