import type { Metadata } from 'next';
import { GuideButton, ScreenGuide } from '@digital-ekub/web-kit/ui';
import { GUIDES } from '@/lib/guides';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <main className="staff-auth">
      <LoginForm />
      <GuideButton guides={GUIDES} label="Show me how" />
      <ScreenGuide guides={GUIDES} />
    </main>
  );
}
