import type { Metadata } from 'next';
import { AuthFlow } from '@/components/AuthFlow';

export const metadata: Metadata = { title: 'Create an account' };

export default function Page() {
  return <AuthFlow mode="register" />;
}
