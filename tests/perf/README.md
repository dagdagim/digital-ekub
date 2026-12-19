# Performance tests (k6)

Scenarios for the targets in docs/13 §7. They run with the `grafana/k6` image, so k6 doesn't need to be installed.

| Script               | Scenario                                                        | Pass condition (thresholds)                                               |
| -------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `login-dashboard.js` | 500 customers sign in, then reload the home screen every 5–10 s | reads p95 < 300 ms, login p95 < 800 ms, errors < 0.1%                     |
| `webhook-burst.js`   | signed provider callbacks at 200/s for 5 min                    | every delivery acknowledged, intake p99 < 200 ms                          |
| `discovery.js`       | discovery search at 100 requests/s                              | p95 < 250 ms, errors < 0.1% (needs `PUBLIC_EKUB_ENABLED`)                 |
| `soak.js`            | 150 customers (30% of peak) for 8 h                             | reads p95 < 300 ms, errors < 0.1%; memory and queue lag on the dashboards |

The deadline-evaluation target (100k obligations in under 5 min without blocking the API) is a worker job. It isn't HTTP load, so it's measured on the perf stack by seeding obligations and timing the `deadlines` queue on the queue metrics.

## Running

1. **Use a dedicated perf stack.** Never run these against production, and never against staging while others are using it. Give it a production-shaped database and its own Redis, and set:
   - `TRUST_PROXY_HOPS=1`. The API limits requests per client IP; with this, k6 can stand in for many clients via `X-Forwarded-For` (`SPREAD_IPS=1`). It's only safe where the API can't be reached except through the load generator.
   - `WEBHOOK_RATE_LIMIT_PER_MINUTE=12000`, the per-IP callback limit sized for a 200/s burst.
2. **Seed users and write the k6 settings file** (gitignored; it holds a test PIN and the sandbox signing key):

   ```sh
   PERF_PIN=<6-digit test PIN> PERF_ENVIRONMENT=dedicated \
     pnpm --filter @digital-ekub/api perf:seed --count 500 --out ../../tests/perf/.env.perf
   ```

3. **Run a scenario:**

   ```sh
   docker run --rm -v "$PWD/tests/perf:/perf" -w /perf --env-file tests/perf/.env.perf \
     -e BASE_URL=https://api.perf.example -e SPREAD_IPS=1 grafana/k6 run login-dashboard.js
   ```

   You can change the size with `VUS`, `RAMP`, `HOLD`, `RATE` and `DURATION`. k6 exits non-zero when a threshold fails.

## Local smoke results (2026-12-18)

These are from one laptop: one API process in development mode, plus the web and admin dev servers and Docker Desktop, all on the same machine. They prove the scripts work. They are **not** capacity numbers.

| Run                    | Result                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| dashboard, 200 VUs     | reads p95 225 ms ✓; login p95 2.1 s ✗; 0.26% errors, mostly Docker Desktop connection timeouts |
| dashboard, 500 VUs     | Docker Desktop's host bridge timed out new connections, so there's no API result               |
| webhooks, 50/s × 30 s  | p99 30 ms, 0 errors ✓                                                                          |
| webhooks, 200/s × 30 s | one process saturated at about 72/s; p99 7.8 s ✗                                               |
| discovery              | refused with `PUBLIC_EKUB_DISABLED`, which is correct at launch (private Ekubs only)           |

What this means for production sizing, to confirm on the perf stack:

- **Login cost is mostly Argon2 PIN checks.** These run on Node's libuv thread pool, which has 4 threads by default. The Helm chart raises `UV_THREADPOOL_SIZE` and scales the API horizontally.
- **Webhook intake per API process is around 50–70/s** on a laptop. The 200/s burst needs several API replicas (the HPA in the chart) and the per-IP webhook limit sized as above.
