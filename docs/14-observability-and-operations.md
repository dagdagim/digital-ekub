# 14 — Observability and Operations

## 1. Signals

| Signal | Implementation | Retention |
|---|---|---|
| Logs | pino JSON → stdout → collector (OTel/Fluent Bit) → Loki or OpenSearch. Fields: `ts`, `level`, `msg`, `requestId`, `traceId`, `spanId`, `userIdHash`, `route`, `status`, `durationMs`, `module`. Redaction list enforced (see [10 §7](10-security-architecture.md#7-logging-audit-and-monitoring)) | 30 d hot, 1 y cold |
| Traces | OpenTelemetry SDK (HTTP, Prisma, ioredis, BullMQ, outbound HTTP) → OTel Collector → Tempo/Jaeger; trace context propagated through outbox payloads and job data | 7–14 d |
| Metrics | OTel metrics / Prometheus: RED per route, queue depth/lag/failures, provider latency & error rate, circuit state, DB pool, Redis | 13 months (downsampled) |
| Errors | Sentry (backend, web, Flutter) with release tracking and PII scrubbing | 90 d |
| Audit | `audit_logs` (DB, hash-chained) + daily anchor export to WORM storage | Per legal retention (D-10) |

## 2. Business and financial metrics (dashboards + alerts)

| Metric | Alert |
|---|---|
| Payments by status per provider (rate) | Failure rate > 20% over 15 min; zero successes for 30 min during business hours |
| Payments in `PENDING_PROVIDER` > 30 min | count > threshold |
| `NEEDS_REVIEW` payments / payouts | any new item → finance queue; > 10 → page |
| Payouts `SUBMITTED` > SLA | page finance on-call |
| Webhook signature failures | > 5 in 10 min → security alert |
| Ledger integrity job result | any drift → page + automatic payout pause |
| Reconciliation unresolved count/age | items older than 48 h |
| Overdue obligations ratio per group | informational; organizer digest |
| OTP send volume and SMS spend | > 3× baseline/hour → alert (SMS pumping) |
| Refresh-token reuse events | > baseline → security alert |
| DLQ size per queue | financial DLQ > 0 → page |

## 3. SLOs (launch)

| SLO | Target |
|---|---|
| API availability (5xx-free requests) | 99.5% / 30 d |
| Read latency p95 | < 300 ms |
| Webhook intake success | 99.9% |
| Verified payment → contribution settled | p95 < 60 s after provider confirmation |
| Notification for payment confirmation | p95 < 2 min |

## 4. Runbooks (in `docs/runbooks/`, written during Phases 4–7)

Provider outage · payment stuck in `NEEDS_REVIEW` · payout unknown outcome · ledger drift detected ·
reconciliation mismatch · webhook forgery spike · SMS provider outage / OTP delivery failure ·
suspected account takeover · organizer fraud report · database failover · Redis loss (rebuild from
DB ticks) · key/secret rotation · data subject request · incident communication (am/en templates).

## 5. Backups and disaster recovery

* PostgreSQL: continuous WAL archiving (PITR) + daily base backups, encrypted, copied to a second
  location; RPO ≤ 5 min, RTO ≤ 4 h.
* Object storage: versioning + replication; KYC objects lifecycle-managed per retention.
* Redis: not backed up as a source of truth; AOF for faster recovery of in-flight jobs.
* Monthly automated restore into an isolated environment with integrity job execution; quarterly DR
  exercise documented.

## 6. Operational controls for money

* `system_config.payouts.paused` kill switch (approval-gated to unpause) — automatically set by ledger
  drift or critical reconciliation mismatch.
* Per-provider enable/disable without deploy.
* Daily finance review: reconciliation summary, suspense balance, NEEDS_REVIEW queue, payouts
  executed, fees/revenue.
* Four-eyes on every manual money action (enforced in code, see [11](11-authorization-matrix.md)).
