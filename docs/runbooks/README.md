# Runbooks

Operational procedures for Digital Ekub (docs/14 §4). Each runbook names the signal that starts it,
the first five minutes, the diagnosis, the fix, and how to close it. All admin calls are under
`/api/v1` with a staff token; money-affecting actions need step-up and, where marked, a second
approver.

**Status:** draft (Phase 5). Owners review each runbook before launch and after every use.

| Runbook | Typical signal |
|---|---|
| [Alert triage and the fire drill](00-alerts-and-fire-drill.md) | Any `ALERT` log line or on-call webhook |
| [Payment provider outage](01-provider-outage.md) | Payment failure rate, `PAYMENTS_STUCK` |
| [Payment stuck in NEEDS_REVIEW](02-payment-needs-review.md) | `NEEDS_REVIEW_BACKLOG` |
| [Payout with an unknown outcome](03-payout-unknown-outcome.md) | `PAYOUTS_PAST_SLA`, payout `NEEDS_REVIEW` |
| [Ledger drift detected](04-ledger-drift.md) | Integrity job failure, automatic payout pause |
| [Reconciliation mismatch](05-reconciliation-mismatch.md) | `RECON_UNRESOLVED_AGED` |
| [Webhook forgery spike](06-webhook-forgery-spike.md) | `WEBHOOK_FORGERY_SPIKE` |
| [SMS outage or OTP delivery failure](07-sms-outage.md) | `critical-sms` DLQ, user reports, `SMS_VOLUME` |
| [Suspected account takeover](08-account-takeover.md) | Refresh-token reuse, user report |
| [Organizer fraud report](09-organizer-fraud.md) | Disputes, `ORGANIZER_DISPUTE_CLUSTER` |
| [Database failover](10-database-failover.md) | DB health check, 5xx spike |
| [Redis loss](11-redis-loss.md) | Redis health check, queues stalled |
| [Key and secret rotation](12-key-rotation.md) | Schedule, suspected leak |
| [Data subject request](13-data-subject-request.md) | Customer request |
| [Incident communication](14-incident-communication.md) | Any customer-visible incident |

## Shared tools

| Need | Call |
|---|---|
| Open alerts | `GET /admin/operations/alerts?status=OPEN` (`ops:read`) |
| Acknowledge / resolve an alert | `POST /admin/operations/alerts/:id/acknowledge` · `/resolve` (`ops:manage`) |
| Run the monitor now | `POST /admin/operations/monitor/run` |
| Queue health | `GET /admin/operations/queues` |
| Dead letters | `GET /admin/operations/dead-letters?status=OPEN` · `POST …/:id/replay` · `POST …/:id/discard` |
| Pause payouts (immediate) | `PUT /admin/config/payouts.paused` `{"value":{"paused":true,"reason":"…"},"reason":"…"}` |
| Resume payouts (second approver) | same call with `{"paused":false}` → approve with `POST /admin/approval-requests/:id/decide` |
| Holds | `POST /admin/risk-events` (manual hold) · `PATCH /admin/risk-events/:id` (release) |
| Audit trail | `GET /admin/audit-logs?resourceId=…` · `GET /admin/audit/chain-status` |
| Exports | `POST /admin/reports` (CSV, 60-second link, audited) |

Severity: **CRITICAL** pages immediately (any financial DLQ job, ledger drift); **HIGH** pages in
business hours and is reviewed within 1 h otherwise; **MEDIUM/LOW** go to the daily review.
