// Login + dashboard reads, 500 virtual users: p95 < 300 ms, errors < 0.1% (docs/13 §7).
import { sleep } from 'k6';
import { dashboard, login, userIndex } from './lib.js';

const VUS = Number(__ENV.VUS || 500);

export const options = {
  scenarios: {
    dashboard: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMP || '2m', target: VUS },
        { duration: __ENV.HOLD || '5m', target: VUS },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    'http_req_duration{kind:read}': ['p(95)<300'],
    'http_req_duration{name:POST /auth/login}': ['p(95)<800'],
    http_req_failed: ['rate<0.001'],
    checks: ['rate>0.999'],
  },
};

let session;

export default function () {
  // Each virtual user is one customer: sign in once, then come back to the home screen.
  session ??= login(userIndex());
  dashboard(session);
  // A customer glances at the home screen now and then (and each may make 120 requests a minute).
  sleep(5 + Math.random() * 5);
}
