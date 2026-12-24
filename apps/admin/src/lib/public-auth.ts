import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { postToApi, problem, readJson, relay, sameOrigin } from '@digital-ekub/web-kit/server';
import { bff } from '@/lib/bff';

/**
 * Forwards a signed-out staff onboarding form (first administrator, sign-up, invitation) to the
 * API with only the named fields. The answer can hold an authenticator key: it goes to this page
 * once, uncached, and is not kept here.
 */
export async function forwardPublic(
  req: NextRequest,
  path: string,
  fields: readonly string[],
  answer: readonly string[],
): Promise<NextResponse> {
  if (!sameOrigin(req)) return problem(403, 'CSRF_REJECTED', 'cross-origin request');
  const input = await readJson<Record<string, unknown>>(req);
  if (!input) return problem(400, 'VALIDATION_FAILED', 'Invalid request');
  try {
    const res = await postToApi(bff, req, path, Object.fromEntries(fields.map((f) => [f, input[f]])));
    if (!res.ok) return await relay(res);
    const data = (await res.json()) as Record<string, unknown>;
    return NextResponse.json(Object.fromEntries(answer.map((f) => [f, data[f]])), {
      status: res.status,
      headers: { 'cache-control': 'no-store' },
    });
  } catch {
    return problem(502, 'UPSTREAM_UNAVAILABLE', 'The API is not reachable');
  }
}

export const KEY_ANSWER = ['email', 'totpUri', 'totpSecret'] as const;
