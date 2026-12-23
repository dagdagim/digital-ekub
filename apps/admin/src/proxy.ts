import { NextResponse, type NextRequest } from 'next/server';

/**
 * Per-request CSP nonce (Next.js Proxy), as in the customer app: nothing inline runs without the
 * nonce, so an injected script cannot run in the most privileged UI. Pages are rendered per
 * request (app/layout.tsx), so every response carries a fresh nonce.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  // ID photos are shown straight from object storage, through links that live a few minutes.
  const storage = (process.env.UPLOAD_ORIGINS ?? '')
    .split(/[\s,]+/)
    .filter((o) => /^https?:\/\/[^/\s;']+$/.test(o));
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // The dev overlay sets inline style attributes; production pages use none.
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    ['img-src', "'self'", 'data:', 'blob:', ...storage].join(' '),
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!bff|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
