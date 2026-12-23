# Go-live checklist (Phase 7)

Launch scope: **TRACKING mode, private Ekubs only** (`CUSTODY_ENABLED=false`, `PUBLIC_EKUB_ENABLED=false`; docs/16 Phase 7). Production refuses to start custody without a recorded authorisation reference, so this scope is enforced, not just configured.

This list combines the release gates (docs/13 §8) and the readiness checklist (docs/15 §7). Every item needs an owner and evidence before the go/no-go meeting.

**Status key:**
- ✅ done and evidenced in this repository;
- 🟡 ready in the repository but must run on real infrastructure;
- ⛔ open; needs a person, a contract or an environment that doesn't exist yet.

Last reviewed: 2026-12-18.

## Release gates (docs/13 §8)

| Gate | Status | Evidence / what is left |
|---|---|---|
| All suites green | ✅ | `ci.yml`: format, lint, typecheck, unit, integration (Testcontainers, incl. OpenAPI drift) and build. `mobile.yml`: Flutter analyse and test. `e2e.yml`: browser journey across web and admin. Local results are recorded in the commit that adds this file. |
| No open high/critical vulnerabilities | 🟡 | Running: `security.yml` (gitleaks, `pnpm audit --prod` at high, CodeQL, Trivy on all images with an SBOM) and `dast.yml` (ZAP baseline nightly, API active scan weekly; it covers the unauthenticated surface, and an authenticated scan still needs a staging test account). Left: the first green runs on staging, and the **external penetration test** (web, API, mobile, admin) with findings closed. ⛔ The test needs a vendor and a staging environment. |
| Migration tested against a production-shaped snapshot | 🟡 | The migration image (`apps/api/Dockerfile --target migrate`) runs as a Helm pre-upgrade Job. Left: restore a masked production-shaped snapshot on staging, run the Job, then the integrity checks (`restore:drill --dump <snapshot>` covers restore + checks). |
| Financial integrity job green on staging after full regression | 🟡 | `ledger.integrity` runs nightly. The restore drill also runs it on the restored copy. Left: green on staging after the full regression. |
| Financial-domain reviewer sign-off for money modules | ⛔ | CODEOWNERS requires two reviewers for ledger, payments, payouts and migrations. Left: name the reviewer and record the sign-off. |

## Readiness (docs/15 §7)

| Item | Status | Evidence / what is left |
|---|---|---|
| Legal sign-off for the operating mode | ⛔ | Open decisions D-01, D-03, D-06, D-07 and D-08 (docs/17). TRACKING mode is the conservative default, but it still needs a written opinion. |
| Hosting and data residency | ⛔ | D-09 is open. The Helm chart (`infra/helm/digital-ekub`) is provider-neutral: it assumes Kubernetes ≥ 1.27, an NGINX ingress, managed PostgreSQL 18 with PITR, two Redis instances, S3-compatible storage, ClamAV and an OTel collector. |
| Provider contracts (SMS, push; payments later) | ⛔ | Launch needs only the SMS aggregator and FCM. Payment providers stay off (`PAYMENT_PROVIDERS_ENABLED` empty). Confirm the providers' webhook source ranges and burst rates; `WEBHOOK_RATE_LIMIT_PER_MINUTE` is sized from them. |
| Secrets in a secret manager; rotation tested | 🟡 | Production refuses inline secrets. The chart mounts files from Kubernetes Secrets, and the migration Job uses a separate schema-owner credential. Rotation is in runbook 12. Left: rehearse it on staging. |
| Backups and restore drill passed | ✅ / 🟡 | `pnpm --filter @digital-ekub/api restore:drill` passed locally on 2026-12-18 with a fresh dump: all 5 migrations applied, row counts equal in 67 tables, ledger integrity and audit chain green; restore 7.1 s on 1.7 MiB. Left: managed PITR and an encrypted second-site copy in production, and a drill from a real backup there (`--dump`) with the measured time recorded against the RTO. |
| Capacity test passed | 🟡 | k6 scenarios in `tests/perf` for every docs/13 §7 target. Local smoke runs only (see tests/perf/README.md). Left: a dedicated perf stack. The local runs point to two sizing items: Argon2 login cost (`UV_THREADPOOL_SIZE`, API replicas) and webhook intake per pod (≈50–70/s locally, so 200/s needs several replicas). |
| Monitoring and alerting verified by fire drill | 🟡 | The API, admin API and workers export metrics (OTel → collector → Prometheus). Alert rules (`infra/monitoring/alerts.yaml`) are unit-tested with promtool, including worker silence, which in-app alerts can't report. The fire drill is in runbook 00. Left: run it on staging and confirm the page arrives. |
| Runbooks reviewed | 🟡 | 15 runbooks in `docs/runbooks`. Left: review them with the on-call team. |
| On-call rota, incident response plan, status page | ⛔ | Runbook 14 covers communication. Left: the people, the paging tool and the status page. |
| Support procedures (Amharic and English) | ⛔ | Disputes have SLAs in the product. Left: support scripts and staffing. |
| Data-protection notices published | ⛔ | Terms and privacy versions are tracked per user (`CURRENT_TERMS_VERSION`). Left: the texts, after D-06. |
| Admin portal access | 🟡 | The chart refuses to render without `ingress.adminAllowCidrs`. Staff use password + TOTP, with step-up for sensitive actions. The admin API is a separate deployment reachable only from the portal (NetworkPolicy). Left: the office/VPN ranges and the first staff accounts via `create-staff`, with roles per least privilege. Set `UPLOAD_ORIGINS` for the portal (`components.admin.env` in the chart) to the storage origin, or ID photos won't show to reviewers (CSP `img-src`). |

## Found and fixed while preparing Phase 7

The browser journey, the perf runs and the chart review turned up these defects. They're fixed in the same change:

- **Web: customers couldn't upload identity documents,** so no one could reach KYC L1 and organise. The upload flow is now hash → pre-signed PUT straight to storage → scan → submit, and CSP `connect-src` allows `UPLOAD_ORIGINS`.
- **Web: every `PATCH` that needs `If-Match` failed** (profile, Ekub details). The kit now sends the resource's `etag`.
- **Web: invitation codes (`XXXX-XXXX`) were treated as link tokens,** so joining by code always failed. Invitation links (`/i/<token>`) had no page; they now exist, and a signed-out invitee goes through sign-in and comes back.
- **Admin: the KYC queue named columns the API doesn't return,** so reviewers couldn't see the level. A test now checks the columns against the contract.
- **Images ran as a named user,** which Kubernetes can't verify for `runAsNonRoot`, so pods would have been refused. They now run as UID 10001.
- **Webhook rate limit:** 10/s per IP was below the 200/s burst target. It's now configurable (`WEBHOOK_RATE_LIMIT_PER_MINUTE`).
- **`APP_PUBLIC_URL` defaulted to a port where nothing runs,** which broke invite links locally.
- **Admin: reviewers couldn't see a customer's ID photos,** because the portal's CSP didn't allow the storage origin. `img-src` now includes `UPLOAD_ORIGINS`.
- **Web and mobile: a CBE account number entered under CBE Birr** came back as "Invalid phone number". Both apps now check the number first and explain the mix-up.
