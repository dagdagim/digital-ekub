// Customer web smoke test against a running web app and a local API (development only).
//
//   API_URL=http://localhost:3000 WEB_URL=http://localhost:3200 node scripts/smoke.mjs
//
// Registers a throwaway customer through the BFF, reading the SMS code from the API's
// development SMS sink (enabled only outside production), then signs out, signs in again,
// opens the main screens' API calls, checks CSRF and the allow-list, performs a PIN step-up
// and a PIN reset. It prints statuses only: the generated phone number is masked and the PIN
// never leaves this process.
import { randomInt } from 'node:crypto';

const WEB = process.env.WEB_URL ?? 'http://localhost:3200';
const API = process.env.API_URL ?? 'http://localhost:3000';
const ORIGIN = new URL(WEB).origin;

const phone = `+2519${String(randomInt(10_000_000, 99_999_999))}`;
const masked = `${phone.slice(0, 6)}****${phone.slice(-2)}`;
const pinFor = () => {
  // A PIN the API accepts: no repeated or sequential digits.
  for (;;) {
    const p = String(randomInt(100_000, 999_999));
    if (!/(\d)\1/.test(p) && !'0123456789 9876543210'.includes(p.slice(0, 3))) return p;
  }
};
let pin = pinFor();

const jar = new Map();
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

function store(res) {
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [pair, ...attrs] = c.split(';');
    const i = pair.indexOf('=');
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1);
    const expired = attrs.some((a) => /max-age=0/i.test(a)) || value === '';
    if (expired) jar.delete(name);
    else jar.set(name, value);
  }
}
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
const csrf = () => [...jar].find(([k]) => k.endsWith('ekub_web_csrf'))?.[1];

async function web(method, path, body, { origin = ORIGIN, withCsrf = true } = {}) {
  const headers = { cookie: cookieHeader(), accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET') {
    if (origin) headers.origin = origin;
    if (withCsrf && csrf()) headers['x-csrf-token'] = csrf();
  }
  const res = await fetch(`${WEB}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  store(res);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

/** Latest SMS code sent to the phone, from the development sink. */
async function smsCode(previous) {
  for (let i = 0; i < 20; i++) {
    const res = await fetch(`${API}/api/v1/dev/sms-sink?phone=${encodeURIComponent(phone)}`);
    if (res.ok) {
      const list = await res.json();
      const items = Array.isArray(list) ? list : (list.data ?? []);
      const text = items.map((m) => (typeof m === 'string' ? m : (m.body ?? m.text ?? JSON.stringify(m))));
      const codes = text.map((t) => /\b(\d{6})\b/.exec(t)?.[1]).filter(Boolean);
      const latest = codes[0] ?? null;
      if (latest && latest !== previous) return latest;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

async function main() {
  console.log(`customer ${masked} against ${WEB}`);

  const page = await fetch(`${WEB}/register`);
  check('register page renders', page.status === 200);
  check('CSP with a nonce', /script-src[^;]*'nonce-/.test(page.headers.get('content-security-policy') ?? ''));
  const home = await fetch(`${WEB}/`, { redirect: 'manual' });
  check(
    'signed-out home redirects to sign-in',
    home.status === 307 && /\/login/.test(home.headers.get('location') ?? ''),
  );

  // Registration: phone → SMS code → PIN.
  const reg = await web('POST', '/bff/auth/register', { phone, locale: 'en' });
  check('register sends a code', reg.status === 202, String(reg.status));
  check(
    'device cookie set',
    [...jar.keys()].some((k) => k.endsWith('ekub_web_device')),
  );
  let code = await smsCode(null);
  check('SMS code in the development sink', Boolean(code));
  const bad = await web('POST', '/bff/auth/verify', {
    challengeId: reg.data?.challengeId,
    code: code === '000000' ? '111111' : '000000',
  });
  check('wrong code refused', bad.status >= 400, String(bad.status));
  const ver = await web('POST', '/bff/auth/verify', { challengeId: reg.data?.challengeId, code });
  check(
    'code verified, PIN step next',
    ver.status === 200 && ver.data?.next === 'REGISTRATION',
    String(ver.status),
  );
  const noTerms = await web('POST', '/bff/auth/complete-registration', { pin, acceptTerms: false });
  check('terms must be accepted', noTerms.status === 400, String(noTerms.status));
  const done = await web('POST', '/bff/auth/complete-registration', { pin, acceptTerms: true });
  check(
    'registration completes and signs in',
    done.status === 200 && done.data?.ok === true,
    String(done.status),
  );
  check('no token in the page response', !JSON.stringify(done.data ?? {}).includes('accessToken'));
  check('session cookies set', [...jar.keys()].some((k) => k.endsWith('ekub_web_rt')) && Boolean(csrf()));

  // Screens' API calls through the BFF.
  for (const p of [
    'users/me',
    'ekubs?limit=5',
    'contributions?limit=5',
    'contribution-records/pending-attestation',
    'notifications?limit=5',
    'auth/sessions',
    'auth/devices',
    'users/me/payout-accounts',
    'users/me/verification',
    'subscriptions/me',
    'subscription-plans',
  ]) {
    const r = await web('GET', `/bff/api/v1/${p}`);
    check(`GET ${p}`, r.status === 200, String(r.status));
  }
  const me = await web('GET', '/bff/api/v1/users/me');
  check('me is the new customer', me.data?.phoneMasked?.endsWith(phone.slice(-2)) ?? false);

  // Boundaries.
  for (const p of ['admin/users', 'dev/sms-sink', 'auth/refresh', 'auth/login']) {
    const r = await web('GET', `/bff/api/v1/${p}`);
    check(`not forwarded: ${p}`, r.status === 404, String(r.status));
  }
  const evil = await web(
    'POST',
    '/bff/api/v1/notifications/read-all',
    {},
    { origin: 'https://evil.example' },
  );
  check('cross-site write refused', evil.status === 403, String(evil.status));
  const noToken = await web('POST', '/bff/api/v1/notifications/read-all', {}, { withCsrf: false });
  check('write without CSRF token refused', noToken.status === 403, String(noToken.status));
  const readAll = await web('POST', '/bff/api/v1/notifications/read-all', {});
  check('write with CSRF token accepted', readAll.status < 300, String(readAll.status));

  // PIN step-up, then a step-up-protected call.
  const wrong = await web('POST', '/bff/api/v1/auth/step-up', {
    pin: pin === '135792' ? '246813' : '135792',
  });
  check('wrong PIN step-up refused', wrong.status === 401, String(wrong.status));
  const step = await web('POST', '/bff/api/v1/auth/step-up', { pin });
  check('PIN step-up', step.status === 200 || step.status === 204, String(step.status));

  // Sign out, then back in with the PIN on the same (now trusted) browser.
  const out = await web('POST', '/bff/auth/logout', {});
  check('sign out', out.status === 204 || out.status === 200, String(out.status));
  const after = await web('GET', '/bff/api/v1/users/me');
  check('signed out: API refused', after.status === 401, String(after.status));
  const login = await web('POST', '/bff/auth/login', { phone, pin });
  check('sign in with phone and PIN', login.status === 200 || login.status === 202, String(login.status));
  if (login.status === 202) {
    code = await smsCode(code);
    const dv = await web('POST', '/bff/auth/verify', { challengeId: login.data?.challengeId, code });
    check('new-browser code signs in', dv.status === 200 && dv.data?.ok === true, String(dv.status));
  }
  const me2 = await web('GET', '/bff/api/v1/users/me');
  check('signed in again', me2.status === 200, String(me2.status));
  await web('POST', '/bff/auth/logout', {});

  // PIN reset: phone → SMS code → new PIN → sign in with it.
  const reset = await web('POST', '/bff/auth/pin-reset', { phone });
  check('PIN reset sends a code', reset.status === 202, String(reset.status));
  code = await smsCode(code);
  const rv = await web('POST', '/bff/auth/verify', { challengeId: reset.data?.challengeId, code });
  check('reset code verified', rv.status === 200 && rv.data?.next === 'PIN_RESET', String(rv.status));
  pin = pinFor();
  const np = await web('POST', '/bff/auth/complete-pin-reset', { pin });
  check('new PIN saved', np.status === 204, String(np.status));
  const login2 = await web('POST', '/bff/auth/login', { phone, pin });
  check('sign in with the new PIN', login2.status === 200 || login2.status === 202, String(login2.status));
  await web('POST', '/bff/auth/logout', {});

  console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('smoke aborted:', e instanceof Error ? e.message : e);
  process.exit(1);
});
