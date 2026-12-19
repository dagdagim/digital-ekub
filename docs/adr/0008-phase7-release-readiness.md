# ADR 0008: Phase 7 release readiness

* **Status:** accepted (Phase 7, 2026-12-18)
* **Owners:** platform, security, financial-domain reviewer
* **Builds on:** docs/13 §6–8 (security, performance, release gates), docs/15 (deployment), docs/16 Phase 7

## Context

Phase 7 turns a working system into one that can be released. That takes four things:
- regression in a real browser;
- performance and security testing;
- production infrastructure, backups, monitoring and on-call;
- a production deploy in TRACKING mode with private groups only.

Several Phase 7 items can't be done from the repository: the hosting choice (D-09), the external penetration test, the legal opinions, and the people (on-call, support). This ADR records what the repository now provides, the choices made, and what's left. Item-level status is in [docs/go-live-checklist.md](../go-live-checklist.md).

## Decisions

### Browser regression: one cross-portal journey, nightly

`apps/web/e2e` (Playwright) runs the launch journey end to end:
1. Two customers register and upload an ID (direct to storage, scanned).
2. A compliance officer approves both in the admin portal.
3. One customer creates a private Ekub, invites by code and by link, and opens it.
4. The other customer joins.

The test also fails on any Content-Security-Policy violation. It runs against a stack the workflow starts itself (`e2e.yml`, nightly and on demand), because OTPs come from the development SMS sink. Locally, `PW_CHANNEL=chrome` uses the installed browser.

Writing it found six defects that blocked the journey; they're listed in the go-live checklist. Notably, the web app had no document upload, so no customer could ever become an organiser. Unit tests and contract checks hadn't caught any of them, which is why this test is a release gate.

### Metrics: OTel metrics from the API and workers, alerting in Prometheus

The API exports metrics through the existing OTel SDK (OTLP to the collector at `infra/otel/collector.yaml`): HTTP server duration, plus worker gauges for:
- the ops-monitor heartbeat;
- each ops rule's value and whether it's active;
- BullMQ job counts per queue and state.

`infra/monitoring/alerts.yaml` holds the SLO alerts, the ops rules, queue backlogs and capacity. It's unit-tested with promtool. In-app alerting (ADR 0004) stays the primary path. Prometheus is independent of it and covers the one failure the app can't report: **silent workers** (`EkubOpsMonitorStale`). Workers have no HTTP probe for the same reason.

### Kubernetes: one chart, admin API split out, deny-by-default network

`infra/helm/digital-ekub` deploys five workloads:
- `api`, the public API (admin routes off);
- `api-admin` (admin routes on);
- `worker`;
- `web`;
- `admin`.

The chart's main choices:

- **Network:** NetworkPolicies deny everything by default. The admin API is reachable only from the admin portal. The web BFF reaches only the public API. Backend egress is limited to listed CIDRs and ports.
- **Admin ingress:** it refuses to render without `ingress.adminAllowCidrs`.
- **Pods:** they run as UID 10001 with a read-only root filesystem, no capabilities and no service-account token. Secrets are files (`SECRETS_DIR`, mode 0440 through `fsGroup`), and `tini` stays PID 1 (`args`, not `command`).
- **Migrations:** a Helm pre-install/pre-upgrade Job runs them from a separate image (`Dockerfile --target migrate`, just the Prisma CLI and the migrations) with the schema-owner credential. A failure stops the release before any new pod starts.
- **Scaling:** HPAs for api, worker and web, and PDBs for all workloads.

CI lints and renders the chart and validates it with kubeconform.

### Performance: k6 scripts plus a seeded, dedicated perf stack

`tests/perf` covers each docs/13 §7 target; `perf:seed` creates users with trusted devices. The API's per-IP limits are deliberately left in place. The perf stack trusts one proxy hop so k6 can spread synthetic client addresses, and that's documented as safe only on an isolated stack.

The local smoke runs (laptop, so not capacity numbers) showed two sizing facts:
- **Argon2 login cost.** This is why `UV_THREADPOOL_SIZE` is in the chart.
- **About 50–70 webhook intakes per second per API process.** The 200/s burst target needs several replicas, plus a per-IP callback limit sized for providers. That limit was a fixed 600/min (10/s). It's now `WEBHOOK_RATE_LIMIT_PER_MINUTE`: the default stays 600, and the chart sets 12000.

### Security testing in CI

- **`dast.yml`:** a ZAP baseline nightly against staging web and admin, and an active API scan weekly, driven by the OpenAPI contract. Rule actions live in `infra/security/zap/rules.tsv`; header, cookie, XSS and injection findings fail.
- **`security.yml`:** gains Trivy (fixable high/critical fail) and an SPDX SBOM per image.

Reviewing headers for the ZAP rules surfaced a gap: the admin portal allowed `script-src 'unsafe-inline'`. It now uses the same per-request nonce CSP as the customer app. Both apps also send HSTS.

### Backups: managed PITR plus a scripted restore drill

Production backups are the database service's PITR with a second-site copy (docs/15 §3); the chart doesn't run its own dumps. What the repository adds is `restore:drill`. It restores a fresh dump or a given backup into a scratch database and checks it:
- all migrations applied;
- row counts equal to the source;
- the ledger integrity job;
- the audit hash chain.

It then reports timings for comparison with the RTO.

### Local object storage: RustFS instead of MinIO

The MinIO community images are no longer published, so local and CI storage use RustFS (S3-compatible, path-style). `storage:init` creates the buckets and the quarantine bucket's CORS rule for browser uploads. Production uses any S3-compatible service.

## Consequences and what remains

- These can't be done in the repository and stay open:
  - hosting (D-09);
  - the external penetration test;
  - legal sign-off (D-01, D-03, D-06–D-08);
  - on-call, the status page and support;
  - a perf run on real infrastructure;
  - a restore drill from a real production backup.
- Mobile KYC upload isn't built: mobile users verify through the web app for now.
- The discovery perf scenario only becomes meaningful when public Ekubs are enabled (D-03).
