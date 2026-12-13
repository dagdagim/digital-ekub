# 16 — Technical Development Roadmap

Assumed team: 2 backend, 1 Flutter, 1 web, 0.5 DevOps, 0.5 QA, part-time finance/compliance advisor
and legal counsel. Durations are estimates for planning, not commitments; each phase ends with exit
criteria that must be met before the next starts (per the brief: "implement each phase completely").

A **legal/regulatory track** runs in parallel from week 0, because its outcomes gate Phase 4 go-live
and public Ekub.

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  axisFormat  %b
  title Digital Ekub — indicative plan
  section Legal & business
  Regulatory analysis (D-01..D-14)     :l1, 2027-01-04, 10w
  Provider / aggregator negotiations   :l2, 2027-02-01, 14w
  section Engineering
  P1 Technical planning (this set)     :done, p1, 2026-12-07, 2w
  P2 Backend foundation                :p2, 2027-01-04, 5w
  P3 Core Ekub engine                  :p3, after p2, 6w
  P4 Financial engine                  :p4, after p3, 7w
  P5 Notifications & operations        :p5, after p4, 5w
  P6 Client applications               :p6, 2027-03-01, 16w
  P7 Testing & deployment              :p7, after p5, 4w
  Pilot (TRACKING mode, private groups) :pilot, after p7, 6w
```

Client work (P6) starts once P3 endpoints are stable and grows with each backend phase, consuming
the generated contracts.

## Phase 1 — Technical planning ✅ (this document set)
**Exit:** deliverables 01–18 reviewed; open decisions assigned to owners with due dates; ADR-0001..0010
recorded (modular monolith, custody modes, two-book ledger, money representation, no WebSockets,
monorepo + generated contracts, no random draw, staff/customer separation, hosting agnosticism,
outbox).

## Phase 2 — Backend foundation (≈5 weeks)
* Monorepo bootstrap (pnpm, Turborepo, lint/format, CODEOWNERS, CI skeleton, gitleaks).
* NestJS app + worker entrypoints, typed config, pino logging + redaction, OTel, Sentry, problem+json.
* Prisma schema from `docs/schema`, first migrations incl. `constraints.sql`, seed (roles,
  permissions, templates, platform ledger accounts).
* Auth: OTP (SMS sink), registration, PIN, login, device trust, refresh rotation + reuse detection,
  logout, sessions/devices, step-up, staff auth with TOTP.
* AccessControl: roles/permissions, guards, policy service, route-coverage test.
* Common: Money, PhoneNumber (+251), Clock, idempotency interceptor, transaction manager, outbox +
  relay, audit service (hash chain), rate limiting.
* Redis + BullMQ infrastructure, health endpoints, Docker Compose.
**Exit:** AUTH-01..10, SEC-01 (for existing routes), SEC-02, SEC-03, SEC-06 green; OpenAPI generated
and drift-checked; staging environment running.

## Phase 3 — Core Ekub engine (≈6 weeks)
* Users/profile, Identity (KYC manual review), Files (upload, scan).
* Ekub groups + versioned rules + validation; invitations; membership + agreement hash; positions.
* Discovery read model + applications + waitlist (behind `PUBLIC_EKUB_ENABLED`).
* Rounds: activation, schedule generation, round open/close ticks; rule-change proposals + consent.
* Obligation generation and state machine (without payments).
**Exit:** EKB-01..10, SEC-04, SEC-07 green; authorization matrix covers all Phase 3 routes.

## Phase 4 — Financial engine (≈7 weeks)
* Ledger (accounts, posting, reversal, projections, triggers, integrity job).
* Contributions: TRACKING mode end-to-end (off-platform record, attestation, TRACKING book, receipts).
* Payments: provider port, sandbox adapter, payment state machine, webhook pipeline, polling,
  suspense handling; first real adapter **against provider sandbox only**.
* Payouts: eligibility, maker-checker, execution, confirmation, failure/release, tracking payouts.
* Reconciliation runs/records; refunds; fee schedules (disabled); subscriptions + invoices.
**Exit:** PAY-01..12, PO-01..10, LED-01..09, SEC-05, SEC-08 green; nightly integrity job green on
staging for 14 consecutive days of synthetic load. Custodial mode remains **disabled in production**.

## Phase 5 — Notifications and operations (≈5 weeks)
* Notification pipeline, templates (am/en), FCM + SMS adapters, preferences, quiet hours, reminders.
* Disputes (full workflow), refunds via disputes, risk rules and holds.
* Admin APIs: users, KYC, groups, transactions, payouts, disputes, reconciliation, ledger, fees,
  subscriptions, risk, config, approvals, audit, reports; organizer dashboard + reports.
**Exit:** all admin routes in authz matrix; runbooks drafted; DLQ and alerting verified by fire drill.

## Phase 6 — Client applications (≈16 weeks, overlapping)
* Flutter: generated client, Dio auth interceptor (single-flight refresh), secure storage, Riverpod
  repositories, GoRouter guards by session state, FCM handling → refetch, offline-safe behaviour
  (read caching; **no offline financial commands** — commands require connectivity and use
  idempotency keys persisted locally so a retry after reconnect is safe), l10n am/en, error-code mapping.
* Web (customer + organizer): BFF auth routes, TanStack Query hooks (generated), Zod forms, role-based
  routing, organizer reports.
* Admin portal: staff auth with TOTP, step-up flows, queues (KYC, disputes, payouts, recon).
* UI is implemented by the design team on top of these functional layers.
**Exit:** client test suites green; Playwright critical flows green on staging.

## Phase 7 — Testing and deployment (≈4 weeks)
* Full regression, k6 performance and soak, ZAP, external penetration test, remediation.
* Production infrastructure, backups + restore drill, DR exercise, monitoring and on-call.
* Production deploy with **TRACKING mode, private groups only**.
**Exit:** release gates in [13 §8](13-testing-strategy.md#8-release-gates); go-live checklist complete.

## After launch (gated by decisions)
| Increment | Gate |
|---|---|
| Public Ekub | D-03 legal opinion + organizer verification process + compliance staffing |
| Custodial collections (pilot) | D-01/D-02 authorisation + safeguarding + provider contract + pen test |
| Custodial payouts | Above + 4 weeks clean reconciliation on collections |
| Service fees | D-12 legal approval + disclosure review |
| Fayda eKYC integration | Provider access agreement |
| Ethiopian-calendar schedules | D-15 product decision |
