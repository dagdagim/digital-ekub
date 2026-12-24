import type { NextRequest } from 'next/server';
import { forwardPublic, KEY_ANSWER } from '@/lib/public-auth';

export const dynamic = 'force-dynamic';

/** Uses an invitation link once; the new account works at once with the invited role. */
export function POST(req: NextRequest) {
  return forwardPublic(req, '/api/v1/admin/auth/invitation/accept', ['token', 'password'], KEY_ANSWER);
}
