import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { bff } from '@/lib/bff';
import { TOKEN_FRAGMENT } from '@/lib/invite';

export const dynamic = 'force-dynamic';

/**
 * Invitation links (`APP_PUBLIC_URL/i/<token>`, sent by the API). Signed-out invitees sign in
 * or register first and come back here; then the join page opens with the token in the URL
 * fragment, which the page reads and clears.
 */
export default async function InvitationLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(token)) redirect('/invitations');
  const jar = await cookies();
  if (!jar.get(bff.names().refresh)?.value) redirect(`/login?next=${encodeURIComponent(`/i/${token}`)}`);
  redirect(`/invitations#${TOKEN_FRAGMENT}${token}`);
}
