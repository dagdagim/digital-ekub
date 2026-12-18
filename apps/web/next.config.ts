import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Static security headers. The Content-Security-Policy carries a per-request nonce and is set
 * in src/proxy.ts (docs/10 §5: no 'unsafe-inline').
 */
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ['@digital-ekub/web-kit'],
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  turbopack: { root: path.join(import.meta.dirname, '../..') },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default config;
