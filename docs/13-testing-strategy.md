# 13 — Testing Strategy

## 1. Test pyramid and tooling

| Layer | Scope | Tooling | Runs |
|---|---|---|---|
| Domain unit | State machines, Money, schedule computation, eligibility rules, fee calc, journal templates | Jest (or Vitest) + fast-check (property-based) | Every commit, < 60 s |
| Integration | Services + real PostgreSQL 18 + Redis via Testcontainers; triggers, constraints, locks, outbox | Jest + Testcontainers | Every PR |
| API e2e | HTTP through full Nest app: auth, validation, authz matrix, idempotency, error shapes | supertest | Every PR |
| Financial | Ledger invariants, concurrency races, end-to-end money scenarios with sandbox provider | Jest + Testcontainers + sandbox adapter | Every PR (fast set), nightly (full) |
| Contract | OpenAPI drift; breaking-change detection; generated client compiles (TS + Dart); provider adapter fixtures | oasdiff, tsc, `dart analyze`, recorded fixtures | Every PR |
| Web | Data hooks, form validation, BFF auth route handlers; critical flows against staging-like API | Vitest + React Testing Library + MSW; Playwright | Every PR / nightly |
| Mobile | Repositories, Riverpod providers, Dio interceptors (refresh rotation), widget tests for state handling (loading/error/empty/success) | `flutter test`, mocktail; `integration_test` on emulator | Every PR / nightly |
| Security | SAST, dependency, secrets, container, DAST, authz matrix, webhook forgery | CodeQL, OSV/pnpm audit, gitleaks, Trivy, OWASP ZAP | PR + nightly + pre-release |
| Performance | Load and soak on hot paths | k6 | Weekly on staging + before release |
| Recovery | Backup restore, migration rollback-forward | Scripts + staging drills | Monthly / quarterly |

Coverage gates (line/branch): `domain/` ≥ 95%, `ledger`, `payments`, `payouts`, `contributions`
application services ≥ 90%, overall backend ≥ 80%. Coverage is a floor, not the goal — the scenario
lists below are mandatory regardless of coverage.

## 2. Mandatory scenario catalogue

Each scenario is a named test; the list is tracked in CI (a missing scenario test fails the build).

### Authentication
| ID | Scenario | Expected |
|---|---|---|
| AUTH-01 | Valid registration (OTP → PIN → tokens) | 201; user ACTIVE L0; CUSTOMER role; session + trusted device |
| AUTH-02 | Invalid OTP | 400 `OTP_INVALID`, attempts decremented; 6th attempt 423 |
| AUTH-03 | Expired OTP | 410 `OTP_EXPIRED` |
| AUTH-04 | Duplicate phone at completion | 409 `PHONE_ALREADY_REGISTERED`; start step does not reveal existence |
| AUTH-05 | Expired refresh token | 401 `REFRESH_TOKEN_INVALID` |
| AUTH-06 | Refresh token reuse | 401; whole family revoked; risk event; notification queued |
| AUTH-07 | Unauthorized access (no/invalid/expired/wrong-audience token) | 401; customer token on `/admin/*` → 401 |
| AUTH-08 | PIN brute force | lockout after 5; exponential; security SMS |
| AUTH-09 | New device login requires OTP; payout hold applied | 202 challenge; hold visible in eligibility |
| AUTH-10 | Revoked session denied within access-token lifetime | denylist enforced |

### Ekub
| ID | Scenario | Expected |
|---|---|---|
| EKB-01 | Create private group | DRAFT, rules v1 DRAFT, organizer membership |
| EKB-02 | Create public group (verified organizer, flag on) / (unverified or flag off) | 201 / 403 or 422 |
| EKB-03 | Invite via link, code, direct; accept; expired; revoked; maxUses exhausted | membership created / 404 |
| EKB-04 | Apply to public group; approve; reject; withdraw; waitlist when full | correct states; capacity never exceeded under concurrency |
| EKB-05 | Unauthorized access to private group (non-member, other group's organizer) | 404 |
| EKB-06 | Edit financial rules after activation | 422 `RULES_LOCKED_USE_PROPOSAL`; DB trigger blocks direct update |
| EKB-07 | Rule change: unanimous accept / one reject / expiry | applied to future rounds only / rejected |
| EKB-08 | Activation preconditions each failing individually | 422 with exact failed check |
| EKB-09 | Activation generates correct rounds/obligations/deadlines (Addis tz, month-end clamping) | property-based schedule tests |
| EKB-10 | Concurrent last-slot joins | exactly one succeeds |

### Contributions and payments
| ID | Scenario | Expected |
|---|---|---|
| PAY-01 | Successful verified payment | obligation SETTLED; contribution PROVIDER_VERIFIED; balanced journal; receipt; notification |
| PAY-02 | Failed payment | payment FAILED; obligation back to DUE; no journal |
| PAY-03 | Duplicate webhook (same event id / same payload) | stored once as DUPLICATE; single settlement |
| PAY-04 | Duplicate payment request (same idempotency key; different key while one in flight) | replayed response / 409 with existing paymentId |
| PAY-05 | Incorrect amount reported by provider | NEEDS_REVIEW; suspense journal; obligation unsettled; risk event |
| PAY-06 | Late contribution | settled with `isLate=true`; late fee to group pool when configured |
| PAY-07 | Reconciliation mismatch (missing internal / missing at provider / amount) | records created; payouts for group blocked |
| PAY-08 | Webhook says success, status query says pending | stays PENDING_PROVIDER |
| PAY-09 | Out-of-order: FAILED arrives after SUCCEEDED | stays SUCCEEDED → NEEDS_REVIEW event; no regression |
| PAY-10 | Late success after EXPIRED | NEEDS_REVIEW + suspense, no auto-settle |
| PAY-11 | Client-supplied amount or status ignored | server computes; extra fields rejected (400) |
| PAY-12 | Tracking mode: attest confirm / deny / timeout escalation; organizer cannot self-attest | as specified |

### Payouts
| ID | Scenario | Expected |
|---|---|---|
| PO-01 | Eligible payout end-to-end (custodial) | reserve → submit → confirm; balances zero; round COMPLETED |
| PO-02 | Ineligible payout (each check failing) | 422 with failed check |
| PO-03 | Unauthorized approval (requester, recipient, organizer, wrong role) | 403 `MAKER_CHECKER_VIOLATION` / 403; DB trigger also blocks direct insert |
| PO-04 | Duplicate payout execution (double approve click, two workers, job replay) | single attempt, single reservation |
| PO-05 | Failed payout (provider-confirmed) | release journal; request FAILED; round PAYOUT_PENDING |
| PO-06 | Unconfirmed payout (timeout/unknown) | stays SUBMITTED; never auto-retried; NEEDS_REVIEW after SLA |
| PO-07 | Reversal workflow | reversal journals; round reopened; notifications |
| PO-08 | Dual approval above threshold | first approval leaves PENDING_APPROVAL |
| PO-09 | Payout account in cooldown / phone-change hold | ineligible |
| PO-10 | Tracking payout: recipient confirms / denies | COMPLETED / dispute opened |

### Ledger
| ID | Scenario | Expected |
|---|---|---|
| LED-01 | Balanced journal entries for every template | Σdr = Σcr (property test with random amounts) |
| LED-02 | Atomic rollback: failure after entries inserted (e.g. obligation update conflict) | no journal, no balance change, no outbox event |
| LED-03 | Duplicate financial event (same idempotency key) | original returned; differing lines → IdempotencyConflict |
| LED-04 | Invalid entries: unbalanced, single line, zero/negative amount, cross-book, inactive account | rejected by service and by DB trigger (tested separately with raw SQL) |
| LED-05 | UPDATE/DELETE on ledger tables | rejected by trigger and by runtime role privileges |
| LED-06 | Pool overdraw | non-negative trigger aborts |
| LED-07 | Reconciliation and integrity jobs detect injected drift | risk event; payouts paused |
| LED-08 | Concurrency: 200 parallel settlements + payouts on one group | final balances exact; no deadlocks (lock ordering) |
| LED-09 | Money arithmetic: allocation sums to whole; bps rounding modes; parsing edge cases (`"0.10"`, `"1.5"` rejected) | exact |

### Security
| ID | Scenario | Expected |
|---|---|---|
| SEC-01 | Unauthorized API access matrix (every route × role fixture) | exactly as [11](11-authorization-matrix.md) |
| SEC-02 | Privilege escalation: customer sets own role, edits other's membership role, mass-assignment of `status`/`kycLevel`/`role` fields | 400/403/404; unchanged |
| SEC-03 | Rate-limit enforcement on OTP, login, invitation preview, webhooks | 429 with Retry-After |
| SEC-04 | Invalid file uploads: wrong magic bytes, oversized, polyglot PDF, EICAR test file | REJECTED; never downloadable |
| SEC-05 | Webhook forgery: bad signature, replayed valid payload, stale timestamp, wrong provider path | 401 / DUPLICATE; risk event; no state change |
| SEC-06 | Sensitive data never in responses/logs (OTP, hashes, doc numbers, risk details) | snapshot scans of responses + log capture |
| SEC-07 | IDOR on every `:id` route with another user's ids | 404 |
| SEC-08 | Production boot with sandbox provider / custody without authorisation ref | process exits |

## 3. Concurrency testing approach

* Integration tests spawn N parallel transactions (`Promise.all` over separate Prisma clients) on the
  same aggregate and assert invariants after: one success, others 409, exact balances.
* Deterministic "pause points" (test-only hooks injected via DI) allow interleaving two transactions
  at a chosen step to reproduce specific races (e.g. approval during execution).

## 4. Property-based tests (fast-check)

* Random sequences of contributions/payouts/refunds/reversals → trial balance zero, pool ≥ 0, group
  pool = Σin − Σout.
* Random rule configurations → schedule invariants (monotonic, non-overlapping, timezone-correct).
* Random state-machine event sequences → only legal transitions accepted.

## 5. Test data

Synthetic only: factories with deterministic seeds; phone numbers from a reserved test range;
generated Amharic names from a fixed list of fictional names. No production data in any lower
environment; staging uses synthetic seed + sandbox providers.

## 6. Security testing

* SAST (CodeQL) and secret scanning on every PR; dependency (OSV) and container (Trivy) scans block
  high/critical.
* DAST (ZAP baseline) nightly against staging; API scan from the OpenAPI contract weekly
  (`.github/workflows/dast.yml`, rules in `infra/security/zap/rules.tsv`). That scan covers the
  unauthenticated surface; the authenticated scan still needs a staging test account and token
  injection (open, go-live checklist).
* External penetration test (web, API, mobile, admin) before public launch and before enabling any
  custodial flow; findings tracked to closure.
* Threat-model review on every change touching auth, payments, payouts, ledger.

## 7. Performance testing (k6)

Scripts, the perf-stack setup and the latest results: `tests/perf/README.md`.

| Scenario | Target (initial) |
|---|---|
| Login + dashboard reads, 500 virtual users | p95 < 300 ms, error < 0.1% |
| Webhook burst 200/s for 5 min | all stored, p99 intake < 200 ms, processing backlog drains < 5 min |
| Deadline evaluation for 100k obligations | completes < 5 min without blocking API |
| Discovery search 100 rps | p95 < 250 ms (cached) |
| Soak 8 h at 30% peak | no memory growth, no queue lag |

## 8. Release gates

A release to production requires: all suites green; no open high/critical vulnerabilities; migration
tested against a production-shaped snapshot; financial integrity job green on staging after full
regression; sign-off from financial-domain reviewer for changes in money modules.
