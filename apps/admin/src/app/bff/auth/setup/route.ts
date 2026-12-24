import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { postToApi, problem, readJson, relay, sameOrigin } from '@digital-ekub/web-kit/server';
import { bff } from '@/lib/bff';

export const dynamic = 'force-dynamic';

/**
 * One-time creation of the first SUPER_ADMIN. The API checks the setup code and that no
 * SUPER_ADMIN exists yet; the authenticator key it returns goes to this page once and is not kept.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return problem(403, 'CSRF_REJECTED', 'cross-origin request');
  const input = await readJson<{ setupCode?: unknown; email?: unknown; password?: unknown }>(req);
  if (!input) return problem(400, 'VALIDATION_FAILED', 'Invalid request');
  try {
    const res = await postToApi(bff, req, '/api/v1/admin/auth/setup', {
      setupCode: input.setupCode,
      email: input.email,
      password: input.password,
    });
    if (!res.ok) return await relay(res);
    const data = (await res.json()) as { email: string; totpUri: string; totpSecret: string };
    return NextResponse.json(
      { email: data.email, totpUri: data.totpUri, totpSecret: data.totpSecret },
      { status: 201, headers: { 'cache-control': 'no-store' } },
    );
  } catch {
    return problem(502, 'UPSTREAM_UNAVAILABLE', 'The API is not reachable');
  }
}
