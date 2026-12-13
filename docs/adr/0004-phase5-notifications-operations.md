# ADR 0004 — Phase 5 notifications, operations and administration choices

* **Status:** accepted (Phase 5, 2026-12-13)
* **Owners:** backend leads, operations, compliance

## Context

Phase 5 adds the notification pipeline, disputes, risk holds, operational alerting with a
dead-letter store, and the back-office and organizer APIs (docs/05 §11–15, docs/12, docs/14,
docs/16). This ADR records choices the documents left open or that needed a firmer rule in code.

## Decisions

### Notifications

1. **One row per channel, deduplicated by a semantic key.** `notifications` is unique on
   `(dedupe_key, channel)`; inserts use `ON CONFLICT DO NOTHING`. A replayed event or a second
   reminder tick can never send twice. Reminder keys are `reminder:<obligationId>:T-<h>h`.
2. **Templates live in code and in the database.** The code catalog is the source and the seed
   writes version 1 of every key × locale × channel; the store prefers the newest active DB
   version (60 s cache), so wording can change without a deploy. A missing variable is an error,
   never a blank.
3. **Mandatory channels.** SECURITY on every channel, PAYMENT by SMS, and the in-app inbox for
   everything cannot be switched off (`NOTIFICATION_PREFERENCE_LOCKED`). MARKETING is opt-in.
4. **Quiet hours** (`NOTIFICATION_QUIET_HOURS`, Addis Ababa time, default 21–07) delay
   non-urgent push/SMS to the end of the window. SECURITY, PAYMENT, the inbox and the 2-hour
   contribution reminder are delivered at once.
5. **Only the latest reminder after an outage.** The planner sends the smallest offset that has
   passed (48 h, 24 h, 2 h), so a stalled scheduler produces one reminder, not a burst.
6. **Push tokens belong to a device.** `PUT /devices/current/push-token` uses the session's device;
   a token registered by another device moves. FCM `UNREGISTERED` prunes the token.
7. **One processor per queue.** The `notifications` queue has a single processor that maps domain
   events to recipients; the security SMS handler became a service it calls. Two processors on
   one queue would compete for jobs.

### Operations

8. **Dead letters are captured from BullMQ's `failed` event on every worker** (found through
   Nest discovery), only when the failure is final (`finishedOn` set or `UnrecoverableError`).
   Scheduler ticks do not create rows; a failing tick raises `SCHEDULED_JOB_FAILING`.
   `notifications-critical` jobs store no payload because they carry OTPs.
9. **Replay is at-most-once per dead letter.** The row is locked, the job re-added with job id
   `replay-<id>`, and the row marked `REPLAYED` in the same transaction.
10. **Alerts are rows plus a log line plus an optional webhook.** A partial unique index keeps
    one live alert per `dedupe_key`; repeats bump `occurrences`. The error-level log line
    (`"alert":true`) is the paging source; `ALERT_WEBHOOK_URL` is a convenience bridge.
    Monitor alerts resolve themselves when the condition clears.
11. **Ops ticks share one queue.** Monitor, dispute SLA, risk rules and report expiry register in
    an `OpsJobs` registry and run on the `ops` queue's single processor.
12. **The fire drill is a real job** that fails with `UnrecoverableError`, so it exercises the same
    path as any production failure (exit criterion for Phase 5).

### Disputes and risk

13. **A dispute has a respondent.** The organizer for group/round/contribution disputes raised by
    members, the member when the organizer raises one, the other party for payouts. Respondents
    see and answer the dispute but cannot withdraw it.
14. **One open dispute per raiser and object**, enforced by a unique index over
    `COALESCE(payout, contribution, payment, round, group)`; at most `DISPUTE_MAX_OPEN_PER_USER`
    open disputes per customer.
15. **Platform outcomes are limited to what the platform controls** (D-25): records, holds,
    refunds of custodial money (always a second approver through the refund flow), and for
    tracking payouts `CONFIRM_PAID`/`VOID`. Everything else is advisory text in the summary.
16. **Holds are blocking risk events.** An `OPEN`/`ACKNOWLEDGED` blocking event on a group or the
    recipient fails payout eligibility. `ACTIONED`/`DISMISSED` releases it. The organizer dispute
    cluster (3 distinct raisers) and manual holds are blocking; payment-failure velocity is not.

### Administration

17. **Runtime configuration is a registry.** Only keys listed in code can be read or changed;
    values are validated by schema; changes use optimistic concurrency (`expectedVersion`).
    Sensitive keys become a `SYSTEM_CONFIG_CHANGE` approval that executes only if the version has
    not moved. Changes that make the platform safer (pausing payouts) apply at once.
18. **Role changes always need a second admin** (`ROLE_GRANT` approval, `roles:approve`); nobody
    changes their own roles, and the permission cache is invalidated on execution.
    SUPER_ADMIN gained `approvals:decide` so it can decide those requests.
19. **PII is masked by default.** Unmasking is an explicit query flag, needs `users:read_pii`
    and writes an audit record. Suspension revokes sessions and deny-lists their access tokens.
20. **Reports are asynchronous CSV files** in the private bucket, downloadable only by the
    requester through a 60-second link, expired after `REPORT_RETENTION_HOURS`. Cells that a
    spreadsheet would evaluate are prefixed with an apostrophe. Organizer reports need a plan
    whose `limits.reports` lists the type; organizer activity shows member and system events
    without reasons or staff actions.

## Consequences

* Every admin route is in the SEC-01 matrix; new routes fail the build until added.
* Operations has a fire-drill procedure and 14 runbooks (`docs/runbooks/`), drafts to be reviewed
  by the owners before launch.
* SMS and push providers are chosen by configuration; production refuses the dev sinks.
