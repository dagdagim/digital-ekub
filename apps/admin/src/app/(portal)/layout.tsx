import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Providers } from '@/components/Providers';
import { Shell } from '@/components/Shell';
import { bff } from '@/lib/bff';

export const dynamic = 'force-dynamic';

/** Every portal page needs a session cookie; the API decides what the session may do. */
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  if (!jar.get(bff.names().refresh)?.value) redirect('/login');
  return (
    <Providers>
      <Shell>{children}</Shell>
    </Providers>
  );
}
