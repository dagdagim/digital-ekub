// Shared helpers for the k6 scenarios (docs/13 §7). Settings come from the environment; see README.
import http from 'k6/http';
import { check, fail } from 'k6';
import exec from 'k6/execution';

export const BASE = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const USERS = Number(__ENV.PERF_USERS || 500);
const PREFIX = __ENV.PERF_PHONE_PREFIX || '+2519700';
const PIN = __ENV.PERF_PIN || '';

/**
 * Optional synthetic client addresses (SPREAD_IPS=1): the API limits per IP, and in a real
 * deployment traffic arrives from many. Only meaningful against a dedicated perf stack whose API
 * trusts one proxy hop (TRUST_PROXY_HOPS=1) and is not reachable from anywhere else.
 */
export function clientHeaders(seed) {
  if (__ENV.SPREAD_IPS !== '1') return {};
  const n = seed + 1;
  return { 'X-Forwarded-For': `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}` };
}

export function userIndex() {
  return (exec.vu.idInTest - 1) % USERS;
}

export function phoneOf(i) {
  return `${PREFIX}${String(i).padStart(5, '0')}`;
}

/** Signs in a seeded user on their trusted device; returns request params with the bearer token. */
export function login(i) {
  if (!/^\d{6}$/.test(PIN)) fail('PERF_PIN is not set (run perf:seed --out and pass the file to k6)');
  const headers = { 'Content-Type': 'application/json', ...clientHeaders(i) };
  const res = http.post(
    `${BASE}/api/v1/auth/login`,
    JSON.stringify({
      phone: phoneOf(i),
      pin: PIN,
      device: { installationId: `perf-device-${i}`, platform: 'WEB' },
    }),
    { headers, tags: { name: 'POST /auth/login' } },
  );
  if (!check(res, { 'login 200': (r) => r.status === 200 })) {
    fail(`login failed for user ${i}: ${res.status} ${String(res.body).slice(0, 200)}`);
  }
  const token = res.json('tokens.accessToken');
  return { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...clientHeaders(i) } };
}

/** The reads the customer home screen makes (apps/web/src/app/(app)/page.tsx). */
export const DASHBOARD = [
  ['GET /users/me', '/api/v1/users/me'],
  ['GET /ekubs', '/api/v1/ekubs?limit=20'],
  ['GET /contributions', '/api/v1/contributions?limit=20'],
  ['GET /notifications', '/api/v1/notifications?limit=20'],
  [
    'GET /contribution-records/pending-attestation',
    '/api/v1/contribution-records/pending-attestation?limit=20',
  ],
];

export function dashboard(params) {
  const responses = http.batch(
    DASHBOARD.map(([name, path]) => [
      'GET',
      `${BASE}${path}`,
      null,
      { ...params, tags: { name, kind: 'read' } },
    ]),
  );
  check(responses, { 'dashboard all 200': (rs) => rs.every((r) => r.status === 200) });
}
