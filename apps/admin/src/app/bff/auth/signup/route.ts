import type { NextRequest } from 'next/server';
import { forwardPublic, KEY_ANSWER } from '@/lib/public-auth';

export const dynamic = 'force-dynamic';

/** Staff self sign-up: the account waits, with no access, until an administrator approves it. */
export function POST(req: NextRequest) {
  return forwardPublic(req, '/api/v1/admin/auth/signup', ['email', 'password'], KEY_ANSWER);
}
