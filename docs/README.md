# Digital Ekub — Phase 1 Technical Deliverables

Design baseline for Digital Ekub (እቁብ), a digital rotating-savings platform for Ethiopia.
No application code yet; Phase 2 starts from these documents.

## The deliverables

| # | Deliverable (from the brief) | Document |
|---|---|---|
| 1 | Complete technical architecture document | [01-technical-architecture.md](01-technical-architecture.md) |
| 2 | System architecture diagram | [01 §4](01-technical-architecture.md#4-system-context-and-container-diagram) |
| 3 | Repository and folder structure | [02-repository-structure.md](02-repository-structure.md) |
| 4 | Database ER diagram | [03 §2](03-database-design.md#2-entity-relationship-diagram) |
| 5 | Complete database schema | [schema/schema.prisma](schema/schema.prisma) + [schema/constraints.sql](schema/constraints.sql), explained in [03](03-database-design.md) |
| 6 | Backend module architecture | [04-backend-module-architecture.md](04-backend-module-architecture.md) |
| 7 | API specification | [05-api-specification.md](05-api-specification.md) |
| 8 | Detailed Ekub business lifecycle | [06-ekub-lifecycle.md](06-ekub-lifecycle.md), [07-contributions-and-payouts.md](07-contributions-and-payouts.md) |
| 9 | Financial ledger design | [08-financial-ledger.md](08-financial-ledger.md) |
| 10 | Payment integration architecture | [09-payment-integration.md](09-payment-integration.md) |
| 11 | Security architecture | [10-security-architecture.md](10-security-architecture.md) |
| 12 | Authorization and permissions matrix | [11-authorization-matrix.md](11-authorization-matrix.md) |
| 13 | Background job architecture | [12-background-jobs-and-notifications.md](12-background-jobs-and-notifications.md) |
| 14 | Testing strategy | [13-testing-strategy.md](13-testing-strategy.md) |
| 15 | Deployment architecture | [15-deployment-architecture.md](15-deployment-architecture.md) (+ [14 observability & operations](14-observability-and-operations.md)) |
| 16 | Technical development roadmap | [16-development-roadmap.md](16-development-roadmap.md) |
| 17 | Unresolved business and regulatory decisions | [17-open-decisions.md](17-open-decisions.md) |
| — | Review for conflicts, gaps, weaknesses | [18-architecture-review.md](18-architecture-review.md) |
| — | One visual language for web, admin and mobile | [19-design-system.md](19-design-system.md) |

## Decisions that shape everything

1. **Operating modes.** `TRACKING` (members pay each other off-platform; two-party attestation),
   `PROVIDER_COLLECTED` and `PARTNER_HELD` (custodial). Launch is `TRACKING`-only. Custody stays off
   until legal authorisation exists, and the production server will not start with custody on and no
   authorisation reference recorded.
2. **Two-book double-entry ledger.** `CUSTODY` holds real funds and `TRACKING` is a memo book for
   off-platform money. Ledger records are append-only and balanced, and the database enforces both.
   Amounts are stored as `bigint` santim.
3. **Modular monolith** (NestJS) with separate `api` and `worker` processes. Events go through a
   transactional outbox. There are no microservices and no WebSockets in v1.
4. **One monorepo with generated contracts.** OpenAPI is generated from NestJS, and the TypeScript
   (Orval) and Dart (Freezed/Dio) clients are generated from it. Business rules live only in the backend.
5. **Approval, execution and confirmation are separate steps.** Maker and checker must be different
   people, which database triggers enforce. A payout is never retried while its outcome is unknown.
6. **Public Ekub and random-draw allocation are off by default.** Public Ekub is built behind a flag;
   random draw is not built at all. Both wait on a legal review.

Diagrams are Mermaid and render on GitHub and in most Markdown viewers.
