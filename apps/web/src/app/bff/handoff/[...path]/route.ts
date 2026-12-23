import { NextResponse, type NextRequest } from 'next/server';
import { forwardedHeaders, problem, sameOrigin } from '@digital-ekub/web-kit/server';
import { bff } from '@/lib/bff';
import { PHONE_CALLS } from '@/lib/kyc-check';

export const dynamic = 'force-dynamic';

/**
 * The phone half of the ID-photo handoff (/k/<code>). The phone is not signed in, so it cannot use
 * the session proxy: this route forwards only the four calls the phone makes, with the one-time
 * code or the device key the API gave it, and never a cookie. The API checks the key on each call.
 */
const MAX_BODY_BYTES = 16_384;

type Ctx = { params: Promise<{ path: string[] }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  const path = (await ctx.params).path.join('/');
  if (!PHONE_CALLS.test(path)) return problem(404, 'NOT_FOUND', 'Not found');
  if (!sameOrigin(req)) return problem(403, 'CSRF_REJECTED', 'Cross-site request');
  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) return problem(413, 'PAYLOAD_TOO_LARGE', 'Request too large');

  const headers: Record<string, string> = { ...forwardedHeaders(req), 'content-type': 'application/json' };
  const key = req.headers.get('x-handoff-key');
  if (key && /^[A-Za-z0-9_-]{20,200}$/.test(key)) headers['x-handoff-key'] = key;
  const idem = req.headers.get('idempotency-key');
  if (idem && /^[A-Za-z0-9-]{8,128}$/.test(idem)) headers['idempotency-key'] = idem;

  let res: Response;
  try {
    res = await fetch(`${bff.apiUrl()}/api/v1/kyc/handoffs/${path}`, {
      method: 'POST',
      headers,
      body,
      cache: 'no-store',
    });
  } catch {
    return problem(502, 'SERVICE_UNAVAILABLE', 'Digital Ekub is not reachable');
  }
  return new NextResponse(await res.arrayBuffer(), {
    status: res.status,
    headers: {
      'content-type': res.headers.get('content-type') ?? 'application/json',
      'cache-control': 'no-store',
    },
  });
}
