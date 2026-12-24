import { NextResponse, type NextRequest } from 'next/server';
import { bff } from '@/lib/bff';

/**
 * Per-request CSP nonce (Next.js Proxy). Next applies the nonce to its own scripts; nothing
 * inline runs without it. Pages are dynamically rendered so every response gets a fresh one.
 */
export function proxy(request: NextRequest) {
  // A shared Ekub link opened signed out: sign in first, then come back to it with its ?ref=.
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/discover') && !request.cookies.get(bff.names().refresh)?.value) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname + search);
    return NextResponse.redirect(login);
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  // Document uploads go straight from the browser to object storage (pre-signed PUT).
  const uploads = (process.env.UPLOAD_ORIGINS ?? '')
    .split(/[\s,]+/)
    .filter((o) => /^https?:\/\/[^/\s;']+$/.test(o));
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // The dev overlay sets inline style attributes; production pages use none.
    dev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    ['connect-src', "'self'", ...uploads].join(' '),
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
