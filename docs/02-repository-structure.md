# 02 — Repository and Folder Structure

## 1. Decision: one monorepo

A single Git monorepo holds backend, web, admin, mobile, contracts, infrastructure and docs.

* **Why**: the API contract is the integration point between four clients and one backend. Keeping
  them in one repo lets a single pull request change an endpoint, regenerate clients, and update all
  callers, with CI proving they still compile. Atomic, reviewable, versioned together.
* **Tooling**: pnpm workspaces + Turborepo for the TypeScript projects (cached builds/tests).
  Flutter lives in the same repo but is built by its own toolchain (`melos` for its internal packages).
* **Release units** stay independent: `api`, `worker`, `web`, `admin` are separate container images;
  mobile ships through app stores with its own version. The API is versioned (`/api/v1`) and
  backwards-compatible within a major version, because old mobile builds stay in the field.

## 2. Tree

```
digital-ekub/
├── apps/
│   ├── api/                          # NestJS modular monolith (api + worker entrypoints)
│   │   ├── src/
│   │   │   ├── main.ts               # HTTP entrypoint
│   │   │   ├── worker.ts             # BullMQ worker entrypoint (no HTTP listener)
│   │   │   ├── app.module.ts
│   │   │   ├── config/               # typed, validated configuration (zod)
│   │   │   ├── common/               # cross-cutting: guards, interceptors, filters, pipes,
│   │   │   │   ├── auth/             #   decorators, Money, PhoneNumber, Clock, pagination,
│   │   │   │   ├── errors/           #   problem+json, idempotency, transaction manager
│   │   │   │   ├── idempotency/
│   │   │   │   ├── money/
│   │   │   │   ├── outbox/
│   │   │   │   ├── persistence/
│   │   │   │   └── telemetry/
│   │   │   └── modules/
│   │   │       ├── auth/             # each module: api/ application/ domain/ infrastructure/ events/
│   │   │       ├── users/
│   │   │       ├── identity/         # KYC
│   │   │       ├── access-control/   # roles + permissions (RolesModule)
│   │   │       ├── ekub/
│   │   │       ├── membership/
│   │   │       ├── invitation/
│   │   │       ├── discovery/
│   │   │       ├── rounds/
│   │   │       ├── contributions/
│   │   │       ├── payments/
│   │   │       │   └── infrastructure/providers/
│   │   │       │       ├── provider.port.ts
│   │   │       │       ├── aggregator/   # first real integration (contracted aggregator)
│   │   │       │       ├── telebirr/
│   │   │       │       ├── mpesa-et/
│   │   │       │       ├── cbe/
│   │   │       │       └── sandbox/      # dev/test only; refused at boot in production
│   │   │       ├── ledger/
│   │   │       ├── payouts/
│   │   │       ├── reconciliation/
│   │   │       ├── notifications/
│   │   │       ├── disputes/
│   │   │       ├── organizer/
│   │   │       ├── admin/
│   │   │       ├── subscriptions/
│   │   │       ├── reports/
│   │   │       ├── audit/
│   │   │       ├── risk/
│   │   │       └── files/            # upload scanning, pre-signed URLs
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/           # Prisma migrations + raw SQL (triggers, CHECKs, partial indexes)
│   │   │   └── seed/                 # synthetic, deterministic seed data (no real PII)
│   │   ├── test/
│   │   │   ├── unit/                 # pure domain tests (no DB)
│   │   │   ├── integration/          # Testcontainers Postgres + Redis
│   │   │   ├── e2e/                  # HTTP-level via supertest
│   │   │   ├── financial/            # ledger invariants, concurrency, property-based
│   │   │   └── fixtures/
│   │   ├── Dockerfile
│   │   └── .env.example
│   │
│   ├── web/                          # Next.js — customers + organizers (functional integration only)
│   │   ├── src/app/                  # App Router; route handlers act as BFF for httpOnly cookies
│   │   ├── src/features/             # feature folders using generated hooks
│   │   ├── src/lib/api/              # thin wrapper around generated client
│   │   ├── tests/                    # Vitest
│   │   ├── e2e/                      # Playwright: launch journey across web + admin (ADR 0008)
│   │   ├── Dockerfile
│   │   └── .env.example
│   │
│   ├── admin/                        # Next.js — internal administration portal (separate deploy)
│   │   └── … same layout as web …
│   │
│   └── mobile/                       # Flutter app
│       ├── lib/
│       │   ├── main.dart
│       │   ├── app/                  # router (GoRouter), DI, env flavours
│       │   ├── core/                 # Dio setup, auth interceptor, secure storage, errors, l10n
│       │   └── features/             # feature-first: auth, ekub, contributions, payouts, …
│       │       └── <feature>/{data,application,presentation}/
│       ├── packages/
│       │   └── api_client/           # GENERATED from OpenAPI (Dio, plain classes; ADR 0007); do not edit
│       ├── test/                     # unit + widget tests
│       ├── integration_test/
│       ├── l10n/                     # app_en.arb, app_am.arb
│       └── .env.example              # build-time flavour config only — never secrets
│
├── packages/
│   ├── api-contracts/
│   │   ├── openapi/openapi.v1.json   # GENERATED from NestJS, committed, drift-checked in CI
│   │   ├── ts-client/                # GENERATED (Orval): types, Zod schemas, TanStack Query hooks
│   │   └── error-codes.json          # canonical machine error codes shared by all clients
│   ├── eslint-config/
│   └── tsconfig/
│
├── infra/
│   ├── docker/
│   │   ├── docker-compose.yml        # postgres, redis, S3 storage (RustFS), sms sink, otel, api, worker
│   │   └── docker-compose.override.example.yml
│   ├── helm/digital-ekub/            # chart: api, api-admin, worker, web, admin, migration job, network policies
│   ├── k8s/                          # environment overlays (staging, production) — after D-09
│   ├── terraform/                    # optional: cloud/object storage/DNS if cloud-hosted — after D-09
│   ├── monitoring/                   # Prometheus alert rules + promtool tests
│   ├── security/zap/rules.tsv        # ZAP rule actions for the DAST runs
│   └── otel/collector.yaml
│
├── tests/perf/                       # k6 scenarios for docs/13 §7 (README: perf stack, results)
│
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                    # lint, typecheck, unit, integration, contract drift, infra checks, images
│   │   ├── security.yml              # CodeQL, dependency audit, secret scanning, Trivy + SBOM
│   │   ├── e2e.yml                   # nightly: Playwright journey against a stack started in the job
│   │   ├── dast.yml                  # nightly ZAP baseline (web, admin); weekly API scan
│   │   ├── mobile.yml                # flutter analyze/test, build artefacts
│   │   ├── deploy-staging.yml
│   │   └── deploy-production.yml     # manual approval gate, migration job first
│   ├── CODEOWNERS                    # ledger/, payments/, payouts/, migrations/ require 2 reviewers
│   └── pull_request_template.md
│
├── docs/                             # this design set + ADRs + runbooks
│   ├── adr/                          # Architecture Decision Records (one per significant decision)
│   ├── runbooks/
│   └── go-live-checklist.md          # release gates + readiness, with status
│
├── package.json · pnpm-workspace.yaml · turbo.json
└── README.md
```

## 3. Contract pipeline (single source of truth, no duplicated business logic)

```mermaid
flowchart LR
  N["NestJS DTOs + @nestjs/swagger decorators"] -->|"pnpm contracts:generate"| O["openapi.v1.json (committed)"]
  O -->|Orval| T["packages/api-contracts/ts-client<br/>types + Zod + TanStack Query hooks"]
  O -->|swagger_parser| D["apps/mobile/packages/api_client<br/>Dio + Freezed + json_serializable"]
  O -->|oasdiff in CI| B{"Breaking change<br/>vs main?"}
  B -->|yes| F["CI fails unless PR labelled<br/>api-breaking + version bump"]
```

* Clients only consume generated types; they never re-implement rules (eligibility, fees, amounts).
  The backend returns computed values (e.g. `amountDue`, `canPay`, `allowedActions[]`) so clients
  only render state.
* `allowedActions` arrays on resources (e.g. `["PAY", "DISPUTE"]`) are computed by backend policies.
  Clients use them for display only; the backend re-checks on every command.

## 4. Branching, review and versioning

* Trunk-based: short-lived branches → PR → `main`. `main` is always deployable to staging.
* Conventional Commits; release tags per deployable (`api@1.4.0`, `mobile@1.2.0+45`).
* CODEOWNERS: changes under `ledger/`, `payments/`, `payouts/`, `prisma/migrations/`, `access-control/`
  need two approvals including one designated financial-domain reviewer.
* Migrations are forward-only and must be backwards-compatible with the previously deployed app
  version (expand → migrate → contract pattern).
* Every significant decision gets an ADR in `docs/adr/` (template: context, decision, consequences).

## 5. Environment files

Each deployable has an `.env.example` with **placeholder values only**. Real secrets come from the
platform secret store (Kubernetes Secrets backed by an external secret manager / sealed secrets) and
are never committed. A CI secret-scanning step (gitleaks) blocks commits containing credentials.
