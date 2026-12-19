# Alert triage and the fire drill

## How alerts reach people

1. A rule raises an `OperationalAlert` (deduplicated by `dedupeKey`; repeats bump `occurrences`).
2. The API writes an error-level log line `{"alert":true, "alertId", "kind", "severity", …}` —
   the log pipeline's alert rule pages on it.
3. If `ALERT_WEBHOOK_URL` is set, the same payload is POSTed there (Slack/Teams/PagerDuty bridge).
   A live alert is re-sent when its severity rises, or every hour while it stays `OPEN`.
4. Independently of the API, Prometheus evaluates `infra/monitoring/alerts.yaml` on the exported
   metrics: SLO burn (5xx, latency), the same ops rules (`ekub_ops_rule_active`), queue backlogs, and
   **worker silence** (`EkubOpsMonitorStale`): the one failure the in-app path cannot report itself.

Sources: the dead-letter hook (every queue), the ops monitor (every 5 min), dispute SLA breaches,
and scheduled jobs that keep failing (`SCHEDULED_JOB_FAILING`).

## Triage

1. `POST /admin/operations/alerts/:id/acknowledge` with a note — stops hourly re-notification.
2. Find the runbook for the `kind`:

   | kind | Runbook |
   |---|---|
   | `DLQ_JOB` | below, then the runbook for the job's queue |
   | `PAYMENTS_STUCK`, provider failure rate | [01](01-provider-outage.md) |
   | `NEEDS_REVIEW_BACKLOG` | [02](02-payment-needs-review.md) |
   | `PAYOUTS_PAST_SLA` | [03](03-payout-unknown-outcome.md) |
   | `PAYOUTS_PAUSED`, `FINANCIAL_DEAD_LETTERS` | [04](04-ledger-drift.md) / below |
   | `RECON_UNRESOLVED_AGED` | [05](05-reconciliation-mismatch.md) |
   | `WEBHOOK_FORGERY_SPIKE` | [06](06-webhook-forgery-spike.md) |
   | `SMS_VOLUME` | [07](07-sms-outage.md) |
   | `DISPUTE_SLA_BREACH` | assign the dispute (`/admin/disputes?overdue=true`) |

3. Monitor-raised alerts resolve themselves when the condition clears. Resolve the others with
   `POST …/resolve` and a note saying what was done.

## Dead letters

A job lands in `dead_letter_jobs` when it exhausts its retries. Financial queues (payments,
payouts, contributions, reconciliation, ledger-integrity, rounds) raise **CRITICAL**.

1. `GET /admin/operations/dead-letters/:id` — read `failedReason` and the payload.
2. Fix the cause first (provider back, data corrected, deploy).
3. Replay: `POST /admin/operations/dead-letters/:id/replay` (step-up, `Idempotency-Key`). The job is
   re-added once with job id `replay-<id>`; every handler is idempotent, so a replay of work
   that partly happened is safe.
4. Discard only when the work is no longer wanted (superseded, manually completed); the note is
   audited. `notifications-critical` jobs never store a payload (it holds OTPs): resend from the
   source instead.

## Fire drill (quarterly, and after any change to alerting)

Proves the path job failure → DLQ → alert → log → webhook end to end, in any environment.

1. Announce the drill in the on-call channel.
2. `POST /admin/operations/fire-drill` `{"note":"Q1 drill"}` (FINANCE_OPERATOR or SUPER_ADMIN,
   step-up). The response gives `drillId` and `jobId`.
3. Within a minute check:
   * `GET /admin/operations/dead-letters` shows `jobName: fire-drill` with that `jobId`;
   * an alert `DLQ_JOB` / `HIGH` with `dedupeKey dlq:ops` is `OPEN`;
   * the log pipeline paged (search `alertId`), and the webhook target received the message.
4. Replay the dead letter once (it fails again, proving replay), then discard the new row and
   resolve the alert with a note naming the drill.
5. Record the timings and any gap in the drill log. Automated: `test/e2e/operations.e2e-spec.ts`.
