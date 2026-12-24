import type { Metadata } from 'next';
import { InviteForm } from './InviteForm';

export const metadata: Metadata = { title: 'Staff invitation', robots: { index: false } };

export default function InvitePage() {
  return (
    <main className="staff-auth">
      <InviteForm />
    </main>
  );
}
