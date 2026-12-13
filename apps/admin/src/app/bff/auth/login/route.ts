import { NextResponse, type NextRequest } from 'next/server';
import { apiUrl } from '@/lib/server/config';
import { problem } from '@/lib/server/proxy';
import { forwardedHeaders, setCsrfCookie, setSessionCookies } from '@/lib/server/session';
import type { Tokens } from '@/lib/server/tokens';

export const dynamic = 'force-dynamic';

/** Staff sign-in: email + password + TOTP. Tokens go to httpOnly cookies, never to the page. */
export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== req.nextUrl.origin)
    return problem(403, 'CSRF_REJECTED', 'cross-origin request');
  let input: { email?: unknown; password?: unknown; totp?: unknown };
  try {
    input = (await req.json()) as typeof input;
  } catch {
    return problem(400, 'VALIDATION_FAILED', 'Invalid request');
  }
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}/api/v1/admin/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...forwardedHeaders(req) },
      body: JSON.stringify({ email: input.email, password: input.password, totp: input.totp }),
      cache: 'no-store',
    });
  } catch {
    return problem(502, 'UPSTREAM_UNAVAILABLE', 'The API is not reachable');
  }
  if (!res.ok) {
    return new NextResponse(await res.arrayBuffer(), {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') ?? 'application/problem+json' },
    });
  }
  const tokens = (await res.json()) as Tokens;
  const out = NextResponse.json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
  setSessionCookies(out.cookies, tokens);
  setCsrfCookie(out.cookies);
  return out;
}
