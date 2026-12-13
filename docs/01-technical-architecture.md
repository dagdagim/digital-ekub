# 01 — Technical Architecture

> Status: Phase 1 design baseline · Owner: Engineering · Last reviewed: 2026-12-12
> Related: [Repository structure](02-repository-structure.md) · [Database](03-database-design.md) · [Deployment](15-deployment-architecture.md)

## 1. Purpose and scope

Digital Ekub digitises the Ethiopian rotating savings group (እቁብ). It lets people create, join and run
private and public Ekub groups, records every contribution and payout with financial-grade integrity,
and is designed so that real money movement through Ethiopian payment providers can be switched on
**only** once legal authorisation, provider contracts and operational controls exist.

This document fixes the architecture that every later phase builds on. Where the master prompt was
ambiguous, the safe default chosen here is called out and also tracked in
[17 — Open decisions](17-open-decisions.md).

## 2. The decision that shapes everything: the operating (custody) model

Before any architecture, one business decision determines the regulatory burden, the ledger design,
and which flows are live. The platform supports three operating modes, selected **per deployment and
per group** by configuration — never by code change:

| Mode | Who holds money | Evidence of payment | Regulatory exposure | Availability |
|---|---|---|---|---|
| **TRACKING** (record-keeping) | Members pay the payout recipient / organizer directly, off-platform (cash, bank transfer, Telebirr P2P) | Attestation by **both** payer and receiver, optional receipt upload | Lowest — platform is a record-keeping and coordination tool. Still needs legal confirmation. | **Launch default** |
| **PROVIDER_COLLECTED** (custodial) | Platform's collection account at a licensed provider/aggregator | Authenticated provider callback **and** provider-side status verification | Highest — platform directs/holds customer funds; likely requires NBE authorisation and safeguarding | Behind `CUSTODY_ENABLED` flag; disabled until legal sign-off |
| **PARTNER_HELD** (escrow) | A licensed bank/PSP holds funds in a segregated account; platform is technical service provider | Partner-verified events | Medium — depends on partner agreement and NBE view of the arrangement | Future; same adapter model |

Consequences baked into the design:

* The **ledger has two books**: `CUSTODY` (real funds the platform controls) and `TRACKING`
  (memo book describing money that moved off-platform). Balances from the two books are never mixed.
* Contribution settlement carries an explicit **evidence class** (`PROVIDER_VERIFIED`,
  `PARTNER_VERIFIED`, `MUTUAL_ATTESTATION`). A contribution is never "paid" on one party's say-so:
  in TRACKING mode the payer *and* the recipient must attest; in custodial modes only verified provider
  evidence counts.
* The production boot sequence refuses to start if `CUSTODY_ENABLED=true` but the legal-approval
  configuration record (`system_config.custody_authorisation_ref`) is empty.

## 3. Architectural style

**Modular monolith** (NestJS) with two runtime processes built from the same codebase:

* `api` — stateless HTTP process (REST `/api/v1`), horizontally scalable.
* `worker` — BullMQ consumers + schedulers + outbox relay. Horizontally scalable per queue.

Why not microservices: a single team, one relational source of truth, and financial operations that
need ACID transactions across groups, rounds, contributions and the ledger. Distributed transactions
would add risk with no benefit at this scale. Module boundaries are enforced in code (see §6) so a
module can be extracted later if a real scaling or team-ownership reason appears.

Why REST and not GraphQL: predictable per-endpoint authorisation, simple caching, idempotency keys
per operation, and straightforward OpenAPI code generation for Dart and TypeScript clients.

Why **no WebSockets in v1**: nothing in the requirements needs sub-second push. Status changes reach
users through FCM push notifications, and clients refetch (TanStack Query / Riverpod) on push
receipt or focus. This avoids sticky sessions, connection fan-out and a second auth surface. Revisit
only for a concrete need (e.g. live admin operations board).

## 4. System context and container diagram

```mermaid
flowchart LR
  subgraph Clients
    MOB["Flutter app<br/>Android / iOS"]
    WEB["Next.js web<br/>customer + organizer"]
    ADM["Next.js admin portal<br/>internal network only"]
  end

  subgraph Edge
    WAF["WAF / CDN / TLS termination<br/>rate limiting"]
    IGW["Internal ingress<br/>VPN / IP allow-list"]
  end

  subgraph Platform["Digital Ekub platform (modular monolith)"]
    API["api process<br/>NestJS REST /api/v1"]
    WRK["worker process<br/>BullMQ consumers, schedulers,<br/>outbox relay, reconciliation"]
    PG[("PostgreSQL 18<br/>primary + replica")]
    RD[("Redis<br/>queues, rate limits, cache")]
    OBJ[("S3-compatible storage<br/>KYC docs, evidence, receipts")]
  end

  subgraph External
    PAY["Payment providers / aggregator<br/>Telebirr, M-PESA ET, CBE (adapters)"]
    SMS["SMS gateway<br/>(configurable)"]
    FCM["Firebase Cloud Messaging"]
    KYC["Identity provider<br/>(e.g. Fayda — future)"]
    OBS["Sentry · OpenTelemetry collector<br/>logs / metrics / traces"]
  end

  MOB -->|HTTPS + bearer| WAF
  WEB -->|HTTPS cookie via BFF| WAF
  ADM -->|HTTPS + MFA| IGW
  WAF --> API
  IGW --> API
  PAY -->|signed webhooks| WAF
  API --> PG
  API --> RD
  API --> OBJ
  WRK --> PG
  WRK --> RD
  WRK --> OBJ
  WRK --> PAY
  API --> PAY
  WRK --> SMS
  WRK --> FCM
  WRK --> KYC
  API -. telemetry .-> OBS
  WRK -. telemetry .-> OBS
```

### Request path for a financial command (e.g. initiate a contribution payment)

```mermaid
sequenceDiagram
  participant C as Client
  participant A as api (Controller → Service)
  participant DB as PostgreSQL
  participant O as outbox_events
  participant W as worker
  participant P as Provider

  C->>A: POST /contributions/:id/pay (Idempotency-Key)
  A->>A: AuthN (JWT) → AuthZ (permission + ownership) → DTO validation
  A->>DB: BEGIN; lock obligation; insert payment_transaction(CREATED); insert outbox event; COMMIT
  A->>P: initiateCollection (via adapter, with our reference)
  P-->>A: checkout/USSD-push reference
  A->>DB: payment_transaction → PENDING_PROVIDER
  A-->>C: 202 Accepted {paymentId, status: PENDING_PROVIDER, nextAction}
  P-->>A: Webhook (signed)
  A->>DB: store raw webhook (unique provider event id) → 200 OK
  W->>DB: process webhook job
  W->>P: verify status server-to-server (never trust webhook alone)
  W->>DB: BEGIN; payment SUCCEEDED; obligation SETTLED; ledger journal (balanced); outbox; COMMIT
  W->>C: push notification "payment confirmed"
```

## 5. Technology stack (confirmed, with versions to pin in Phase 2)

| Layer | Choice | Notes |
|---|---|---|
| Backend runtime | Node.js 24 LTS, TypeScript (strict) | |
| Backend framework | NestJS 11 | Modules, guards, interceptors, pipes |
| ORM / migrations | Prisma (current stable) + raw SQL migrations | Raw SQL for triggers, CHECK constraints, partial indexes that Prisma cannot express |
| Database | PostgreSQL 18 | Native `uuidv7()`, `timestamptz`, row-level locking, deferrable constraint triggers |
| Cache / queues | Redis 7 (AOF persistence) + BullMQ | Redis is **never** a source of truth for money |
| Object storage | S3-compatible (MinIO locally) | Server-side encryption, private buckets, pre-signed URLs only |
| Validation | `class-validator` DTOs (backend), Zod (web) | Web Zod schemas generated from OpenAPI |
| API docs | `@nestjs/swagger` → OpenAPI 3.1 | Committed artefact, drift-checked in CI |
| Mobile | Flutter (stable), Riverpod, GoRouter, Dio, Freezed, json_serializable, flutter_secure_storage, firebase_messaging | API client generated from OpenAPI |
| Web | Next.js (App Router), React, TypeScript, TanStack Query, Zod, React Hook Form | Customer+organizer app and separate admin app |
| Observability | pino (JSON logs with redaction), OpenTelemetry SDK → OTel Collector, Sentry | Trace IDs propagated into logs and jobs |
| CI/CD | GitHub Actions | Lint, typecheck, test, contract drift, security scans, image build, deploy |
| Containers | Docker, Docker Compose (local), Kubernetes + Helm (staging/prod) | See [deployment](15-deployment-architecture.md) |

**Recommendation on payment integration path** (challenge to the prompt's direct-integration
assumption): Ethiopian licensed payment aggregators already expose Telebirr, CBE Birr, M-PESA and
cards behind one API. Integrating one aggregator first is the fastest route to a *legally contracted*
collection channel; direct Telebirr/M-PESA/CBE adapters follow when volumes justify it. The adapter
architecture ([09](09-payment-integration.md)) supports both without touching business logic.

## 6. Internal architecture of the monolith

Each NestJS module follows the same layering. Controllers never contain business rules; financial
logic lives in domain services that can be invoked from HTTP, jobs or tests identically.

```
module/
  api/            controllers, request/response DTOs, OpenAPI decorators
  application/    use-case services (commands/queries), transaction boundaries
  domain/         entities, value objects (Money, PhoneNumber), state machines, policies
  infrastructure/ repositories (Prisma), provider adapters, queue producers
  events/         domain event definitions published via the outbox
```

Rules enforced by `eslint-plugin-boundaries` (or `dependency-cruiser`) in CI:

1. A module may import another module **only** through its exported public service interface — never
   its repositories or Prisma models.
2. Only `LedgerModule` writes to `ledger_*` tables. Everyone else calls `LedgerService.post(...)`.
3. Only `PaymentsModule` talks to payment providers.
4. `domain/` folders import nothing from NestJS, Prisma or HTTP — pure TypeScript, unit-testable.

### Cross-cutting building blocks

| Concern | Mechanism |
|---|---|
| Transactions | `TransactionManager.run(fn, { isolation })` wrapping Prisma interactive transactions; financial writes use `SERIALIZABLE` or explicit `SELECT … FOR UPDATE` row locks with deterministic lock ordering |
| Domain events | **Transactional outbox**: events inserted into `outbox_events` in the same DB transaction as the state change; worker relays to BullMQ. No event is lost if Redis is down; no event is emitted for a rolled-back change |
| Idempotency | `Idempotency-Key` header mandatory on money-moving POSTs; `idempotency_keys` table stores request hash + response; unique business keys on ledger/payments/webhooks |
| State machines | Explicit transition tables per aggregate (group, membership, round, obligation, payment, payout); illegal transitions throw `IllegalStateTransition` and are covered by tests |
| Money | `Money` value object over `bigint` santim (1 ETB = 100 santim); no `number` arithmetic on money anywhere |
| Time | Stored as UTC `timestamptz`; business dates as `date` + group timezone `Africa/Addis_Ababa` (UTC+3, no DST); `Clock` injected for testability |
| Audit | `AuditService.record()` in the same transaction as the change; hash-chained append-only `audit_logs` |
| Errors | RFC 9457 `application/problem+json` with stable machine `code` values |
| Config | Typed config schema validated at boot (Zod); boot fails on missing/invalid secrets |

## 7. Data architecture summary

* PostgreSQL is the single source of truth. All financial state lives there.
* Ledger: double-entry, append-only, balanced per journal (DB-enforced), immutable once posted —
  see [08](08-financial-ledger.md).
* Read models: public discovery uses a denormalised `ekub_discovery_view` (materialised view refreshed
  by job) so public endpoints never touch private tables directly.
* Replica: reporting and admin read-heavy queries go to a read replica; anything that precedes a
  financial write reads from the primary.
* Files: KYC documents and dispute evidence in a private bucket, encrypted, referenced by key in
  the DB; access via short-lived pre-signed URLs issued only after an authorisation check, and every
  access is audit-logged.

## 8. Quality attributes and how they are met

| Attribute | Target (initial) | Mechanism |
|---|---|---|
| Financial correctness | Zero unbalanced journals; zero double-settled obligations | DB constraints + triggers, idempotency, daily integrity job, property-based tests |
| Availability | 99.5% API monthly (launch); payments degrade gracefully | Stateless api, retries with backoff, provider circuit breakers, queue buffering |
| Latency | p95 < 300 ms for reads, < 800 ms for commands excluding provider calls | Indexes, replica reads, cached discovery |
| Security | OWASP ASVS L2 baseline; L3 for auth, payments, admin | See [10](10-security-architecture.md) |
| Auditability | Every state change on money, membership, roles, KYC is attributable | Audit log + ledger + webhook archive |
| Recoverability | RPO ≤ 5 min, RTO ≤ 4 h | PITR (WAL archiving), tested restores monthly |
| Low-bandwidth friendliness | Small payloads, cursor pagination, ETags | Ethiopia mobile networks are variable |

## 9. Ethiopian localisation decisions

* **Currency**: ETB only; stored as integer santim; API transmits decimal strings with exactly two
  decimals (`"1500.00"`).
* **Phone numbers**: stored E.164 (`+2519XXXXXXXX`, `+2517XXXXXXXX`); input accepts `09…`, `07…`,
  `9…`, `7…`, `2519…`, `+2519…`; validated by libphonenumber **and** an allow-list of mobile prefixes
  held in configuration (operators may add ranges).
* **Time zone**: `Africa/Addis_Ababa`. Deadlines are "end of local day" converted to a UTC instant at
  schedule time and stored as such.
* **Calendars**: Gregorian is the computation calendar. Ethiopian calendar is a presentation concern
  (server-side for notifications/receipts, client-side for UI) via one shared conversion
  implementation per platform, tested against the same fixture table. Ethiopian-calendar *schedules*
  (e.g. "every Ethiopian month", with the 5/6-day Pagume) are an open decision — see
  [D-15](17-open-decisions.md).
* **Languages**: English and Amharic (`en`, `am`) for all server-generated text (notifications,
  SMS, receipts, error `detail`); templates keyed by `template_key + locale + version`.

## 10. What is deliberately out of scope for v1

* Lottery/random-draw payout allocation (requires separate legal review — not implemented).
* Bidding/discount Ekub variants (interest-like economics; regulatory risk).
* Lending, credit scoring, or using pooled funds for anything other than the group's payouts.
* Cross-border payments, non-ETB currencies.
* WebSockets, microservices, multi-region active-active.
* UI/visual design (handled separately by design team).
