import { PhoneCamera } from '@/components/PhoneCamera';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Take your ID photos · Digital Ekub', robots: { index: false } };

/**
 * Opened on a phone from the QR on the ID-check page: take the photos here, then go back to the
 * computer to send them. No sign-in: the one-time code in the link is the key.
 */
export default async function PhoneHandoff({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="phone-handoff">
      <PhoneCamera token={/^[A-Za-z0-9_-]{20,200}$/.test(token) ? token : ''} />
    </main>
  );
}
