import type { NextRequest } from 'next/server';
import { forwardPublic } from '@/lib/public-auth';

export const dynamic = 'force-dynamic';

/** Who an invitation link is for, before the person chooses a password. */
export function POST(req: NextRequest) {
  return forwardPublic(
    req,
    '/api/v1/admin/auth/invitation',
    ['token'],
    ['email', 'roleKey', 'roleName', 'expiresAt'],
  );
}
