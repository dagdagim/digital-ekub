// Provider webhook burst, 200/s for 5 min: every delivery stored and acknowledged, p99 intake
// < 200 ms (docs/13 §7). Deliveries are signed like the sandbox provider's; their event type is
// one the API stores and marks processed without touching payments, so this measures intake.
// The processing side (a real payment backlog draining in < 5 min) is watched on the queue
// metrics during the run (ekub_queue_jobs, see infra/monitoring).
import crypto from 'k6/crypto';
import http from 'k6/http';
import { check, fail } from 'k6';
import { BASE, clientHeaders } from './lib.js';

const KEY = __ENV.SANDBOX_WEBHOOK_KEY || '';
const RATE = Number(__ENV.RATE || 200);

export const options = {
  scenarios: {
    burst: {
      executor: 'constant-arrival-rate',
      rate: RATE,
      timeUnit: '1s',
      duration: __ENV.DURATION || '5m',
      preAllocatedVUs: 100,
      maxVUs: 400,
    },
  },
  thresholds: {
    'http_req_duration{name:POST /payments/webhooks}': ['p(99)<200'],
    http_req_failed: ['rate==0'],
  },
};

export function setup() {
  if (!/^[0-9a-f]{64}$/.test(KEY)) fail('SANDBOX_WEBHOOK_KEY is not set (run perf:seed --out)');
}

export default function () {
  const body = JSON.stringify({
    eventId: `evt_perf_${__VU}_${__ITER}_${Date.now()}`,
    type: 'account.heartbeat',
    status: 'SUCCEEDED',
  });
  const ts = String(Math.floor(Date.now() / 1000));
  const res = http.post(`${BASE}/api/v1/payments/webhooks/SANDBOX`, body, {
    headers: {
      'Content-Type': 'application/json',
      'x-sandbox-timestamp': ts,
      'x-sandbox-signature': crypto.hmac('sha256', KEY, `${ts}.${body}`, 'hex'),
      ...clientHeaders(__ITER % 8), // a provider delivers from a handful of addresses
    },
    tags: { name: 'POST /payments/webhooks' },
  });
  check(res, { acknowledged: (r) => r.status === 200 });
}
