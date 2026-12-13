# @digital-ekub/api

NestJS modular monolith. One image, two processes:

- `dist/main.js` is the HTTP API under `/api/v1`.
- `dist/worker.js` runs the BullMQ consumers and the outbox relay.

The design is in [docs/](../../docs/README.md).

## Local setup

```powershell
pnpm install
pnpm infra:up                                        # Postgres 18 :5442, Redis :6390 (queue) / :6391 (cache)
Copy-Item apps/api/.env.example apps/api/.env
pnpm --filter @digital-ekub/api keys:generate        # .secrets/: ES256 key, HMAC pepper, field key
pnpm --filter @digital-ekub/api db:migrate
pnpm --filter @digital-ekub/api db:seed
pnpm --filter @digital-ekub/api build
node apps/api/dist/main.js                           # API on :3000, Swagger UI at /docs
node apps/api/dist/worker.js                         # queues: notifications, payments, payouts, ops, reports, outbox relay
```

- File uploads need object storage and ClamAV: `docker compose -f infra/docker/docker-compose.yml --profile storage up -d`
  starts MinIO (:9000, console :9001) and clamd (:3310). Create the `ekub-quarantine` and `ekub-private` buckets once.
- In development, OTP SMS go to the sink. Read them with `GET /api/v1/dev/sms-sink?phone=09...`.
  This route does not exist in staging or production. Push messages go to the Redis list `dev:push:<fcmToken>`.
- Production needs `SMS_PROVIDER=http` (aggregator URL + key file) and `PUSH_PROVIDER=fcm` (project id + service account file); the config refuses the sinks there.
- To create a staff account: `pnpm --filter @digital-ekub/api exec tsx scripts/create-staff.ts --email you@example.et --role AUDITOR`.
  It prints the password and TOTP enrolment URI once.

## Tests

| Command                                            | What runs                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @digital-ekub/api test`             | Unit tests (`src/**/*.spec.ts`): Money, phone numbers, PIN rules, Ekub rules and Addis schedule (property tests), file inspection, ledger templates, payment states, eligibility, notification templates (am/en, SMS length), quiet hours, reminders, CSV export, config registry, SMS/FCM adapters                             |
| `pnpm --filter @digital-ekub/api test:integration` | `test/e2e/*.e2e-spec.ts` against Testcontainers Postgres 18 + Redis: AUTH-01..10, EKB-01..10, PAY/LED/PO, SEC-01..04/06/07, KYC, payout accounts, idempotency, outbox, DB constraints, OpenAPI drift, notifications, disputes and risk holds, operations fire drill (DLQ → alert → webhook), administration and organizer views |
| `pnpm contracts:generate`                          | Regenerates `packages/api-contracts` after an API change                                                                                                                                                                                                                                                                        |

Set `TEST_USE_COMPOSE=1` to run the integration tests against the compose services
(database `ekub_test`) instead of starting containers.

## Rules enforced in code

- **Every route declares exactly one access decision.** The options are `@Public`, `@Authenticated` or `@RequirePermission`. Anything else is rejected at runtime and by the SEC-01 test.
- **Money is integer santim (`bigint`) and only goes through `Money`.** ESLint bans `parseFloat`, `Math.random` and unsafe raw SQL.
- **State changes write audit and outbox records in the same transaction.** Use `AuditService.record(tx, …)` and `OutboxService.add(tx, …)`.
- **Logs never contain bodies, PINs, OTPs, tokens or full phone numbers.** Redaction is defined in `common/logging/logger.config.ts` and covered by the SEC-06 test.

## Modules (Phases 3–5)

- **users**: profile (If-Match), phone change (step-up + OTP to the new number), deletion request, payout accounts (envelope-encrypted, 72-hour cooldown, duplicate detection).
- **files**: upload intent → pre-signed PUT to a quarantine bucket → finalize → worker checks magic bytes, polyglots, active PDF content and ClamAV, strips image metadata, then promotes to the private bucket or purges.
- **kyc**: L1/L2 submissions, staff queue with claim/approve/reject/request-info, audited document views.
- **ekub**: groups, versioned rules with an agreement hash, invitations (link/code/direct), discovery (materialized view) and applications with waitlist, activation (SERIALIZABLE, all-or-nothing), rounds and obligations, round ticks (DUE → OVERDUE with late fee → DEFAULTED), rule-change proposals with consent, staff verification/suspension.

- **ledger**: the double-entry CUSTODY and TRACKING books. Journal templates are the only way to post; idempotency keys, balance projections, reversals and a nightly integrity job (drift pauses payouts). Admin accounts, trial balance and journal reads are included.
- **payments**: a provider port with a sandbox adapter (behaviour chosen by the amount's santim suffix), a state machine with a decision table, signed webhooks (raw body encrypted, forgeries recorded), status polling, expiry and suspense. Success always comes from our own provider query.
- **contributions**: custodial pay (provider collection) and tracking off-platform records with two-party attestation, late fees, and receipts with Ethiopian dates and a verification token.
- **payouts**: eligibility (13 checks), organizer request, maker-checker with dual approval above the threshold, execution (reserve, then submit; unknown outcomes are never resent), confirmation only from provider evidence, failure/release, reversal, and tracking recipient confirmation with disputes.
- **finance**: generic approvals (hashed payload, executed verbatim), refunds, reconciliation (daily 02:00, mismatches block the group's payouts), ledger adjustments, NEEDS_REVIEW payment resolution, fee schedules (records only) and subscriptions/invoices.

- **notifications**: template catalog (am/en, versioned in the database), preferences with mandatory channels, quiet hours (Addis time), push (FCM HTTP v1) and SMS (HTTP aggregator) adapters with dev sinks, inbox, contribution and subscription reminders, deduplicated by semantic key; domain events map to recipients in one processor.
- **operations**: operational alerts (deduplicated, logged at error level and sent to `ALERT_WEBHOOK_URL`), a dead-letter store fed by every queue with replay/discard, an ops monitor (stuck payments, review backlog, payout SLA, forgery spike, aged reconciliation, SMS volume, payouts paused, financial dead letters) and the fire drill. Runbooks: [docs/runbooks](../../docs/runbooks/README.md).
- **disputes**: parties and respondent, duplicate and per-user limits, evidence, messages, staff assign/notes/request-info/escalate, payout blocks, resolution with refunds (second approver) or tracking payout actions, SLA auto-escalation.
- **risk**: risk events and holds (manual, payment-failure velocity, organizer dispute cluster); blocking events stop payout eligibility until released.
- **administration**: staff user search (masked; audited unmasking), suspension with immediate session revocation, role grants through approvals, runtime configuration (sensitive keys through approvals, payout pause immediate), audit search, CSV reports through the `reports` queue, and the organizer dashboard, outstanding list, activity and plan-gated reports.

Deviations from the design docs are recorded in [docs/adr/0002](../../docs/adr/0002-phase3-ekub-deviations.md) (Phase 3), [docs/adr/0003](../../docs/adr/0003-phase4-financial-engine.md) (Phase 4) and [docs/adr/0004](../../docs/adr/0004-phase5-notifications-operations.md) (Phase 5).
