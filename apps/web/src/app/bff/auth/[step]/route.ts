import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import {
  cookieBase,
  endSession,
  postToApi,
  problem,
  readJson,
  relay,
  sameOrigin,
  startSession,
} from '@digital-ekub/web-kit/server';
import { bff } from '@/lib/bff';

export const dynamic = 'force-dynamic';

/**
 * Customer sign-in, registration and PIN reset (docs/10 §2), performed by the BFF so the page
 * never holds an access, refresh or continuation token:
 *
 *   login         { phone, pin }            → signed in, or { challengeId } for a new device
 *   register      { phone, locale }         → { challengeId }
 *   pin-reset     { phone }                 → { challengeId }
 *   verify        { challengeId, code }     → signed in (new device) or { next: REGISTRATION | PIN_RESET }
 *   complete-registration { pin, acceptTerms: true } → signed in
 *   complete-pin-reset    { pin }                    → 204, then sign in with the new PIN
 *   logout
 *
 * The browser gets a stable device id (httpOnly, one year): the API trusts a device after an OTP,
 * so later sign-ins from the same browser need only the PIN.
 */

const FLOW_TTL_SECONDS = 10 * 60;
const deviceCookie = () => bff.cookie('device');
const flowCookie = () => bff.cookie('flow');

function device(req: NextRequest) {
  const existing = req.cookies.get(deviceCookie())?.value;
  const installationId = existing && /^[0-9a-f-]{36}$/.test(existing) ? existing : randomUUID();
  return {
    installationId,
    platform: 'WEB' as const,
    appVersion: 'web-0.1.0',
    fresh: installationId !== existing,
  };
}

function keepDevice(out: NextResponse, d: ReturnType<typeof device>): NextResponse {
  if (d.fresh) {
    out.cookies.set(deviceCookie(), d.installationId, { ...cookieBase(bff), maxAge: 365 * 24 * 3600 });
  }
  return out;
}

type Flow = { purpose: string; token: string };

function readFlow(req: NextRequest): Flow | null {
  const raw = req.cookies.get(flowCookie())?.value;
  if (!raw) return null;
  const i = raw.indexOf(':');
  return i > 0 ? { purpose: raw.slice(0, i), token: raw.slice(i + 1) } : null;
}

function endFlow(out: NextResponse): NextResponse {
  out.cookies.set(flowCookie(), '', { ...cookieBase(bff), maxAge: 0 });
  return out;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export async function POST(req: NextRequest, ctx: { params: Promise<{ step: string }> }) {
  const { step } = await ctx.params;
  if (step === 'logout') return endSession(bff, req, '/api/v1/auth/logout');
  if (!sameOrigin(req)) return problem(403, 'CSRF_REJECTED', 'cross-origin request');
  const input = (await readJson<Record<string, unknown>>(req)) ?? {};
  const d = device(req);
  const dev = { installationId: d.installationId, platform: d.platform, appVersion: d.appVersion };

  try {
    switch (step) {
      case 'login': {
        const res = await postToApi(bff, req, '/api/v1/auth/login', {
          phone: str(input.phone),
          pin: str(input.pin),
          device: dev,
        });
        return keepDevice(await startSession(bff, res), d);
      }
      case 'register': {
        const locale = input.locale === 'en' || input.locale === 'om' ? input.locale : 'am';
        const res = await postToApi(bff, req, '/api/v1/auth/register', {
          phone: str(input.phone),
          locale,
          device: dev,
        });
        return keepDevice(await relay(res), d);
      }
      case 'pin-reset':
        return relay(await postToApi(bff, req, '/api/v1/auth/pin/reset', { phone: str(input.phone) }));

      case 'verify': {
        const res = await postToApi(bff, req, '/api/v1/auth/verify-otp', {
          challengeId: str(input.challengeId),
          code: str(input.code),
        });
        if (!res.ok) return relay(res);
        const c = (await res.json()) as { continuationToken: string; purpose: string };
        if (c.purpose === 'LOGIN_NEW_DEVICE') {
          const signedIn = await postToApi(bff, req, '/api/v1/auth/login/device-verified', {
            continuationToken: c.continuationToken,
          });
          return keepDevice(await startSession(bff, signedIn), d);
        }
        if (c.purpose !== 'REGISTRATION' && c.purpose !== 'PIN_RESET') {
          return problem(400, 'VALIDATION_FAILED', 'This code is for a different step');
        }
        const out = NextResponse.json({ next: c.purpose }, { headers: { 'cache-control': 'no-store' } });
        out.cookies.set(flowCookie(), `${c.purpose}:${c.continuationToken}`, {
          ...cookieBase(bff),
          maxAge: FLOW_TTL_SECONDS,
        });
        return keepDevice(out, d);
      }
      case 'complete-registration': {
        const flow = readFlow(req);
        if (flow?.purpose !== 'REGISTRATION')
          return problem(400, 'CONTINUATION_TOKEN_INVALID', 'Start again');
        if (input.acceptTerms !== true)
          return problem(400, 'VALIDATION_FAILED', 'Accept the terms to continue');
        const res = await postToApi(bff, req, '/api/v1/auth/register/complete', {
          continuationToken: flow.token,
          pin: str(input.pin),
          acceptedTermsVersion: process.env.CURRENT_TERMS_VERSION ?? '2026-12-01',
          acceptedPrivacyVersion: process.env.CURRENT_PRIVACY_VERSION ?? '2026-12-01',
        });
        const out = await startSession(bff, res);
        return res.status === 200 ? endFlow(out) : out;
      }
      case 'complete-pin-reset': {
        const flow = readFlow(req);
        if (flow?.purpose !== 'PIN_RESET') return problem(400, 'CONTINUATION_TOKEN_INVALID', 'Start again');
        const res = await postToApi(bff, req, '/api/v1/auth/pin/reset/complete', {
          continuationToken: flow.token,
          newPin: str(input.pin),
        });
        const out = await relay(res);
        return res.ok ? endFlow(out) : out;
      }
      default:
        return problem(404, 'NOT_FOUND', 'Not found');
    }
  } catch {
    return problem(502, 'UPSTREAM_UNAVAILABLE', 'The service is not reachable');
  }
}
