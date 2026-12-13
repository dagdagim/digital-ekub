// End-to-end smoke test of the admin BFF against a running API, as a browser would use it.
// Never prints credentials or tokens; only statuses.
//
//   ADMIN_URL=http://localhost:3100 SMOKE_EMAIL=… SMOKE_PASSWORD=… SMOKE_TOTP_SECRET=… node scripts/smoke.mjs
//
// Any staff account works: every read endpoint its permissions allow is checked. Each run signs in
// once or twice, and staff sign-in allows 5 attempts per 15 minutes per email. It changes no
// business data: the only write is a fire drill (needs ops:manage), which raises and resolves a
// test alert, plus the session's own sign-in, step-up and sign-out.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const BASE = (process.env.ADMIN_URL ?? 'http://localhost:3100').replace(/\/+$/, '');
const { SMOKE_EMAIL: email, SMOKE_PASSWORD: password, SMOKE_TOTP_SECRET: secret } = process.env;
if (!email || !password || !secret) {
  console.error('Set SMOKE_EMAIL, SMOKE_PASSWORD and SMOKE_TOTP_SECRET');
  process.exit(2);
}

// ------------------------------------------------------------------------------- RFC 6238 TOTP
function base32(s) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) {
    const v = alphabet.indexOf(c);
    if (v < 0) throw new Error('bad base32');
    bits += v.toString(2).padStart(5, '0');
  }
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}

export function totp(key, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac('sha1', base32(key)).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** The API refuses a code it has seen; wait for the next 30-second step when needed. */
async function freshCode(used) {
  for (;;) {
    const code = totp(secret);
    if (!used.has(code)) {
      used.add(code);
      return code;
    }
    await new Promise((r) => setTimeout(r, 30_000 - (Date.now() % 30_000) + 500));
  }
}

// ---------------------------------------------------------------------------------- cookie jar
const jar = new Map();
function store(res) {
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(';');
    const i = pair.indexOf('=');
    const name = pair.slice(0, i);
    const value = pair.slice(i + 1);
    if (value === '' || /max-age=0/i.test(line)) jar.delete(name);
    else jar.set(name, value);
  }
}
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
const csrf = () => [...jar].find(([k]) => k.endsWith('ekub_admin_csrf'))?.[1] ?? '';

async function req(method, url, { body, headers = {}, withCsrf = true } = {}) {
  const h = { cookie: cookieHeader(), origin: BASE, ...headers };
  if (body !== undefined) h['content-type'] = 'application/json';
  if (method !== 'GET' && withCsrf) h['x-csrf-token'] = csrf();
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  store(res);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

// -------------------------------------------------------------------------------------- checks
let failures = 0;
function check(name, ok, info = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ` (${info})` : ''}`);
  if (!ok) failures++;
}

const used = new Set();
const ops = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../src/generated/operations.json'), 'utf8'),
);

let r = await req('GET', '/');
check('portal redirects to sign-in without a session', r.status === 307 || r.status === 308);

// A code used in the last two minutes (e.g. by a previous run) is refused as a replay: if the
// first attempt fails, wait for the next code and try once more.
r = await req('POST', '/bff/auth/login', {
  body: { email, password, totp: await freshCode(used) },
  withCsrf: false,
});
if (r.status === 401) {
  used.add(totp(secret));
  r = await req('POST', '/bff/auth/login', {
    body: { email, password, totp: await freshCode(used) },
    withCsrf: false,
  });
}
check('sign-in', r.status === 200, String(r.status));
if (r.status !== 200) {
  console.log('\nsign-in failed; the other checks need a session (5 attempts per 15 minutes per email)');
  process.exit(1);
}
const names = [...jar.keys()];
check(
  'session cookies set',
  ['ekub_admin_rt', 'ekub_admin_at', 'ekub_admin_csrf'].every((n) => names.some((k) => k.endsWith(n))),
);

r = await req('GET', '/bff/api/v1/admin/auth/me');
check(
  'me',
  r.status === 200 && Array.isArray(r.data?.permissions),
  `${r.data?.permissions?.length} permissions`,
);
const permissions = new Set(r.data?.permissions ?? []);

r = await req('GET', '/');
check('dashboard page renders', r.status === 200);

// Every list or read operation without path parameters that the account may call.
for (const op of Object.values(ops)) {
  if (op.method !== 'GET' || op.pathParams.length > 0 || op.path.includes('/auth/')) continue;
  if (!op.permissions.every((p) => permissions.has(p))) continue;
  const res = await req('GET', `/bff${op.path}${op.paginated ? '?limit=5' : ''}`);
  check(`GET ${op.path}`, res.status === 200, String(res.status));
}

r = await req('GET', '/bff/api/v1/dev/sandbox');
check('non-admin API paths are not proxied', r.status === 404);

r = await req('POST', '/bff/api/v1/admin/operations/monitor/run', { withCsrf: false });
check('mutation without CSRF token is refused', r.status === 403, r.data?.code);

// Signing in with a TOTP code counts as a step-up, so a step-up action works straight away.
r = await req('GET', '/bff/api/v1/admin/auth/me');
check('sign-in grants a step-up window', Boolean(r.data?.stepUpExpiresAt));

r = await req('POST', '/bff/api/v1/admin/auth/step-up', { body: { totp: '000000' } });
check('a wrong step-up code is refused', r.status === 401, r.data?.code);

r = await req('POST', '/bff/api/v1/admin/auth/step-up', { body: { totp: await freshCode(used) } });
check('step-up', r.status === 200 || r.status === 201, String(r.status));

r = await req('POST', '/bff/api/v1/admin/operations/fire-drill', { body: { note: 'portal smoke test' } });
check('step-up action (fire drill) is accepted', r.status === 202, `${r.status} ${r.data?.code ?? ''}`);

// Force a refresh: pretend the access token expired, then send parallel requests.
const expName = [...jar.keys()].find((k) => k.endsWith('ekub_admin_at_exp'));
const oldRefresh = [...jar].find(([k]) => k.endsWith('ekub_admin_rt'))[1];
jar.set(expName, '0');
const parallel = await Promise.all([1, 2, 3, 4].map(() => req('GET', '/bff/api/v1/admin/auth/me')));
check(
  'parallel requests share one refresh',
  parallel.every((p) => p.status === 200),
  parallel.map((p) => p.status).join(','),
);
const newRefresh = [...jar].find(([k]) => k.endsWith('ekub_admin_rt'))[1];
check('refresh token rotated', newRefresh !== oldRefresh);

r = await req('GET', '/bff/api/v1/admin/auth/me');
check('session survives the rotation', r.status === 200, String(r.status));

r = await req('POST', '/bff/auth/logout');
check('sign-out', r.status === 204, String(r.status));
r = await req('GET', '/bff/api/v1/admin/auth/me');
check('signed out', r.status === 401, r.data?.code);

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
