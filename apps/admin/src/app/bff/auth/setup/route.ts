import type { NextRequest } from 'next/server';
import { forwardPublic, KEY_ANSWER } from '@/lib/public-auth';

export const dynamic = 'force-dynamic';

/**
 * One-time creation of the first SUPER_ADMIN. The API checks the setup code and that no
 * SUPER_ADMIN exists yet; the authenticator key it returns goes to this page once and is not kept.
 */
export function POST(req: NextRequest) {
  return forwardPublic(req, '/api/v1/admin/auth/setup', ['setupCode', 'email', 'password'], KEY_ANSWER);
}
