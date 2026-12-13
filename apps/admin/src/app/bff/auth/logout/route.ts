import { NextResponse, type NextRequest } from 'next/server';
import { apiUrl } from '@/lib/server/config';
import { problem } from '@/lib/server/proxy';
import { clearSessionCookies, csrfProblem, forwardedHeaders, readSession } from '@/lib/server/session';
import { refreshTokens } from '@/lib/server/tokens';

export const dynamic = 'force-dynamic';

/** Ends the API session (best effort) and always clears the cookies. */
export async function POST(req: NextRequest) {
  const csrf = csrfProblem(req);
  if (csrf) return problem(403, 'CSRF_REJECTED', csrf);
  const session = readSession(req);
  const forwarded = forwardedHeaders(req);
  try {
    let token = session.access && session.accessExpiresAt > Date.now() + 5_000 ? session.access : null;
    if (!token && session.refresh) token = (await refreshTokens(session.refresh, forwarded)).accessToken;
    if (token) {
      await fetch(`${apiUrl()}/api/v1/admin/auth/logout`, {
        method: 'POST',
        headers: { ...forwarded, authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
    }
  } catch {
    // The session may already be gone; the cookies are cleared either way.
  }
  const out = new NextResponse(null, { status: 204 });
  clearSessionCookies(out.cookies);
  return out;
}
