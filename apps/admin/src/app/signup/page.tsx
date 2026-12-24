import type { Metadata } from 'next';
import { SignupForm } from './SignupForm';

export const metadata: Metadata = { title: 'Create a staff account', robots: { index: false } };

export default function SignupPage() {
  return (
    <main className="staff-auth">
      <SignupForm />
    </main>
  );
}
