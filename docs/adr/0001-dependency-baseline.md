# ADR 0001 — Dependency baseline for Phase 2

* **Status:** accepted (Phase 2, 2026-12-12)
* **Owners:** backend leads

## Context

Several core dependencies had new major versions available when Phase 2 started (for example
Prisma 8 release candidates, TypeScript 7, ESLint 10). A money-handling platform needs a
foundation whose behaviour is well understood. It cannot afford to debug pre-release tooling
while building the ledger.

## Decision

Pin to the latest **stable line we have verified end to end** and upgrade deliberately:

| Area | Version | Notes |
|---|---|---|
| Node.js | 24 LTS | `engines` enforces `>=24 <25` |
| pnpm / Turborepo | 11.17 / 2.11 | install scripts allow-listed in `pnpm-workspace.yaml` (`allowBuilds`) |
| TypeScript | 5.9 | TS 7 (native compiler) after the ecosystem's decorator-metadata support is confirmed |
| NestJS | 11.2 | |
| Prisma | 6.19 | Prisma 7+ moves config to `prisma.config.ts` and changes client generation; planned upgrade task |
| PostgreSQL | 18 | `uuidv7()` built in; used for all primary keys |
| Redis | 7 | two instances: queue (noeviction, AOF) and cache (volatile-lru) |
| BullMQ | 5.81 | |
| zod | 3.25 | config validation |
| jose / argon2 / otplib | 5.10 / 0.45 / 12 | ES256 JWT, argon2id, TOTP |
| Jest / ts-jest | 29 | Testcontainers 11 for integration tests |
| ESLint / typescript-eslint | 9 / 8 | flat config |

Rules:

* Production dependencies use caret ranges within the major; Prisma and TypeScript use tilde
  ranges because their minors have changed generated code or type checking before.
* `pnpm-lock.yaml` is committed; CI installs with `--frozen-lockfile`.
* Major upgrades are separate PRs. Each must pass the full integration suite and the
  migration drift check (`prisma migrate diff --exit-code`).
* `pnpm audit --prod --audit-level high` runs in CI weekly and on every PR.

## Consequences

* `tsx` is used only for scripts that do not need Nest dependency injection (seed, key
  generation, staff provisioning). The API and the worker always run from `nest build` output,
  because esbuild does not emit decorator metadata.
* The Prisma 7 upgrade is a planned task before Phase 7 hardening. It covers `prisma.config.ts`,
  the new generator, and removing `package.json#prisma`.
