import type { Metadata } from 'next';
import { AuthFlow } from '@/components/AuthFlow';

export const metadata: Metadata = { title: 'Reset your PIN' };

export default function Page() {
  return <AuthFlow mode="reset" />;
}
