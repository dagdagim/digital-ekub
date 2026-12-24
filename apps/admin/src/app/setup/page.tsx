import type { Metadata } from 'next';
import { SetupForm } from './SetupForm';

export const metadata: Metadata = { title: 'First administrator', robots: { index: false } };

export default function SetupPage() {
  return (
    <main className="staff-auth">
      <SetupForm />
    </main>
  );
}
