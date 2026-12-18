// Soak, 8 h at 30% of peak: no memory growth, no queue lag (docs/13 §7). k6 drives the customer
// load; memory and queue lag are judged on the API/worker metrics over the same window
// (process memory, ekub_queue_jobs, ekub_ops_monitor_last_run_seconds; infra/monitoring).
import { sleep } from 'k6';
import { dashboard, login, userIndex } from './lib.js';

export const options = {
  scenarios: {
    soak: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 150),
      duration: __ENV.DURATION || '8h',
    },
  },
  thresholds: {
    'http_req_duration{kind:read}': ['p(95)<300', 'p(99)<1000'],
    http_req_failed: ['rate<0.001'],
  },
};

let session;
let since = 0;

export default function () {
  // Access tokens are short-lived: sign in again every 10 minutes, like a returning customer.
  if (!session || Date.now() - since > 10 * 60_000) {
    session = login(userIndex());
    since = Date.now();
  }
  dashboard(session);
  sleep(5 + Math.random() * 5);
}
