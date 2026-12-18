// Discovery search, 100 requests/s: p95 < 250 ms (docs/13 §7). Each user may search 60 times a
// minute, so the load is spread over the seeded users.
import http from 'k6/http';
import { check, fail } from 'k6';
import { BASE, login } from './lib.js';

const USERS = Math.min(Number(__ENV.PERF_USERS || 500), 200);
const QUERIES = [
  '',
  'frequency=WEEKLY',
  'frequency=MONTHLY',
  'maxAmount=1000.00',
  'hasCapacity=true&sort=startDate',
  'q=ekub',
];

export const options = {
  scenarios: {
    search: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.RATE || 100),
      timeUnit: '1s',
      duration: __ENV.DURATION || '5m',
      preAllocatedVUs: 50,
      maxVUs: 200,
    },
  },
  thresholds: {
    'http_req_duration{name:GET /discovery/ekubs}': ['p(95)<250'],
    http_req_failed: ['rate<0.001'],
  },
};

export function setup() {
  const sessions = Array.from({ length: USERS }, (_, i) => login(i).headers);
  const probe = http.get(`${BASE}/api/v1/discovery/ekubs?limit=1`, { headers: sessions[0] });
  if (probe.status === 422)
    fail(`discovery is off here (${probe.json('code')}): public Ekubs launch later (PUBLIC_EKUB_ENABLED)`);
  return { sessions };
}

export default function (data) {
  const headers = data.sessions[__ITER % data.sessions.length];
  const q = QUERIES[__ITER % QUERIES.length];
  const res = http.get(`${BASE}/api/v1/discovery/ekubs?limit=20${q ? `&${q}` : ''}`, {
    headers,
    tags: { name: 'GET /discovery/ekubs' },
  });
  check(res, { 'search 200': (r) => r.status === 200 });
}
