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
node apps/api/dist/worker.js                         # SMS delivery + outbox relay
```

- File uploads need object storage and ClamAV: `docker compose -f infra/docker/docker-compose.yml --profile storage up -d`
  starts MinIO (:9000, console :9001) and clamd (:3310). Create the `ekub-quarantine` and `ekub-private` buckets once.
- In development, OTP SMS go to the sink. Read them with `GET /api/v1/dev/sms-sink?phone=09...`.
  This route does not exist in staging or production.
- To create a staff account: `pnpm --filter @digital-ekub/api exec tsx scripts/create-staff.ts --email you@example.et --role AUDITOR`.
  It prints the password and TOTP enrolment URI once.

## Tests

| Command                                            | What runs                                                                                                                                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @digital-ekub/api test`             | Unit tests (`src/**/*.spec.ts`): Money, phone numbers, PIN rules, Ekub rules and Addis schedule (property tests), file inspection                                                        |
| `pnpm --filter @digital-ekub/api test:integration` | `test/e2e/*.e2e-spec.ts` against Testcontainers Postgres 18 + Redis: AUTH-01..10, EKB-01..10, SEC-01..04/06/07, KYC, payout accounts, idempotency, outbox, DB constraints, OpenAPI drift |
| `pnpm contracts:generate`                          | Regenerates `packages/api-contracts` after an API change                                                                                                                                 |

Set `TEST_USE_COMPOSE=1` to run the integration tests against the compose services
(database `ekub_test`) instead of starting containers.

## Rules enforced in code

- **Every route declares exactly one access decision.** The options are `@Public`, `@Authenticated` or `@RequirePermission`. Anything else is rejected at runtime and by the SEC-01 test.
- **Money is integer santim (`bigint`) and only goes through `Money`.** ESLint bans `parseFloat`, `Math.random` and unsafe raw SQL.
- **State changes write audit and outbox records in the same transaction.** Use `AuditService.record(tx, …)` and `OutboxService.add(tx, …)`.
- **Logs never contain bodies, PINs, OTPs, tokens or full phone numbers.** Redaction is defined in `common/logging/logger.config.ts` and covered by the SEC-06 test.

## Modules (Phase 3)

- **users**: profile (If-Match), phone change (step-up + OTP to the new number), deletion request, payout accounts (envelope-encrypted, 72-hour cooldown, duplicate detection).
- **files**: upload intent → pre-signed PUT to a quarantine bucket → finalize → worker checks magic bytes, polyglots, active PDF content and ClamAV, strips image metadata, then promotes to the private bucket or purges.
- **kyc**: L1/L2 submissions, staff queue with claim/approve/reject/request-info, audited document views.
- **ekub**: groups, versioned rules with an agreement hash, invitations (link/code/direct), discovery (materialized view) and applications with waitlist, activation (SERIALIZABLE, all-or-nothing), rounds and obligations, round ticks (DUE → OVERDUE with late fee → DEFAULTED), rule-change proposals with consent, staff verification/suspension. No money moves yet: contributions and payouts are Phase 4.

Deviations from the design docs are recorded in [docs/adr/0002](../../docs/adr/0002-phase3-ekub-deviations.md).
