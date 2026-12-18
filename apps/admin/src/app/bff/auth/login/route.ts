import type { NextRequest } from 'next/server';
import { postToApi, problem, readJson, sameOrigin, startSession } from '@digital-ekub/web-kit/server';
import { bff } from '@/lib/bff';

export const dynamic = 'force-dynamic';

/** Staff sign-in: email + password + TOTP. Tokens go to httpOnly cookies, never to the page. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return problem(403, 'CSRF_REJECTED', 'cross-origin request');
  const input = await readJson<{ email?: unknown; password?: unknown; totp?: unknown }>(req);
  if (!input) return problem(400, 'VALIDATION_FAILED', 'Invalid request');
  try {
    const res = await postToApi(bff, req, '/api/v1/admin/auth/login', {
      email: input.email,
      password: input.password,
      totp: input.totp,
    });
    return await startSession(bff, res);
  } catch {
    return problem(502, 'UPSTREAM_UNAVAILABLE', 'The API is not reachable');
  }
}
