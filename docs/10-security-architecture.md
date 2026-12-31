# 10 — Security Architecture

Baseline: OWASP ASVS 5.0 Level 2 for the whole platform; Level 3 controls for authentication,
payments, payouts, ledger and the admin portal. OWASP Mobile ASVS (MASVS) L2 for the Flutter app.

## 1. Threat model (STRIDE summary of the highest risks)

| # | Threat | Impact | Primary controls |
|---|---|---|---|
| T1 | SIM swap / OTP interception → account takeover → payout redirection | Loss of member funds | PIN as second factor; device binding; new-device and phone-change **payout holds**; payout-account cooldown; SMS alerts to old number; risk events |
| T2 | Organizer fraud (collects early, disappears; redirects payouts) | Group loss, reputational | Payout only to recipient-owned, name-matched accounts; organizer cannot approve platform payouts; early-position restrictions in public groups; KYC L2 + verification for public organizers |
| T3 | Forged/replayed payment webhooks | False settlement | Signature verification, replay protection, mandatory server-side status query |
| T4 | Double payout via race or retry | Loss of pool funds | Partial unique indexes, ledger reservation, non-negative trigger, no blind retries |
| T5 | Insider abuse (staff approving own payout, editing ledger) | Fraud | Maker-checker triggers, immutable ledger, DB role without UPDATE/DELETE on ledger, hash-chained audit, TOTP step-up |
| T6 | IDOR / broken object-level authorization (reading other groups/members) | Privacy breach | Resource-level policy in services; 404 for non-members; automated authz test matrix |
| T7 | KYC document leakage | Severe privacy/legal | Private encrypted bucket, short-lived pre-signed URLs after authz, access audited, documents never in API JSON |
| T8 | OTP/PIN brute force, SMS pumping (toll fraud) | Takeover, cost | Rate limits per phone/IP/device, attempt caps, exponential lockout, SMS budget alarms, prefix allow-list |
| T9 | Malicious uploads | RCE/XSS via files | Pre-signed direct upload, MIME sniffing, size limits, malware scan, re-encode images, served with `Content-Disposition: attachment` from separate domain |
| T10 | Secrets leakage | Provider fraud | Secret manager, no secrets in env files/repo, gitleaks, log redaction |

## 2. Authentication

### Customers (mobile + web)
* **Identity:** phone number verified by OTP.
* **Knowledge factor:** 6-digit PIN, argon2id (memory 64 MiB, t=3, p=1; tuned to ~250 ms on prod
  hardware), weak-PIN deny list.
* **Possession factor:** device binding — each install has an `installationId`; a device becomes
  trusted after OTP. Login on a new device = PIN + OTP. (Future: device-bound key pair with Android
  Keystore / iOS Secure Enclave signing a server nonce.)
* **Step-up:** PIN re-entry within 5 min for 🔒 actions: payout account changes, payout confirmation,
  phone change, session revocation, deletion request.
* **OTP:** 6 digits from CSPRNG, HMAC-SHA256 stored with server pepper, TTL 5 min, 5 attempts,
  resend cooldown 60 s (exponential), per-phone/day cap, never logged, never returned by any API —
  including non-production (dev uses an SMS sink, not a bypass code).

### Staff (admin portal)
* Email + password (≥ 14 chars, breached-password check) + mandatory TOTP; WebAuthn/passkeys as a
  Phase 5 hardening target.
* Admin API reachable only through internal ingress (VPN / zero-trust proxy) with IP allow-listing.
* Separate token audience (`aud=admin`), shorter sessions (8 h absolute, 30 min idle), step-up TOTP
  for sensitive actions.
* Staff accounts are `kind=STAFF`; a staff identity cannot be a group member (prevents
  self-dealing). Staff who also use the product need a separate customer account.

### Tokens and sessions
| Token | Format | Lifetime | Storage |
|---|---|---|---|
| Access | JWT, ES256, `kid` header, claims: `sub`, `sid`, `aud`, `iat`, `exp`, `amr`, `stepUpAt` (no PII, no roles — permissions resolved server-side and cached by `sid`) | 10 min | Mobile memory; web never sees it (BFF) |
| Refresh | 256-bit random opaque, SHA-256 stored | 30 d mobile / 12 h web / 8 h admin absolute; rotated on every use | Mobile: `flutter_secure_storage` (Keystore/Keychain); Web: `__Host-` httpOnly, Secure, SameSite=Strict cookie |

* **Rotation with reuse detection:** a used refresh token presented again revokes the whole session
  family and alerts the user. Exception (2026-12-31): the same refresh sent again within
  `REFRESH_REUSE_GRACE_SECONDS` (default 300), while its replacement is still unused, gets that
  replacement back (kept encrypted in Redis for the window). Parallel requests after an idle spell
  and replies lost on a weak network were signing honest people out as "suspicious".
* **Revocation:** session revocation writes `sid` to a Redis denylist (TTL = access-token lifetime),
  checked by the auth guard, so revocation is effective within seconds.
* **Key management:** signing keys in KMS/HSM where available, else secret manager; rotation every
  90 days with overlapping `kid`s; JWKS endpoint internal only.
* **Web BFF:** Next.js route handlers hold the refresh cookie and attach access tokens server-side;
  CSRF protected by SameSite=Strict + Origin check + double-submit token on state-changing requests.

## 3. Authorization

* Two layers: platform RBAC (roles → permissions) + resource policies (group role, ownership, state).
  Matrix: [11](11-authorization-matrix.md).
* Default deny: every controller method must carry `@RequirePermission(...)` or `@Public()`; a unit test
  enumerates routes and fails if any lacks a decision.
* Object-level checks are performed in application services (so jobs and tests use them too).
* Privilege changes (role grants) go through `ApprovalRequest(ROLE_GRANT)`; `SUPER_ADMIN` cannot
  approve their own grant; break-glass access is time-boxed and alerts security.
* Segregation of duties: `FINANCE_OPERATOR` (prepare) vs `FINANCE_APPROVER` (approve);
  `COMPLIANCE_OFFICER` (KYC decide) cannot approve payouts; support agents never see full PII by
  default.

## 4. Input handling and injection

* DTO validation (`class-validator`, whitelist + forbidNonWhitelisted) on every endpoint; Zod on
  web forms using generated schemas; Dart validation only for UX.
* Prisma parameterises queries; raw SQL is allowed only through tagged templates (`$queryRaw`
  with bound parameters) and is reviewed; `$queryRawUnsafe` is banned by lint.
* Output encoding: API is JSON only; web uses React escaping; CSP with nonces, no `unsafe-inline`.
* Free-text fields (descriptions, announcements, notes) stored as plain text, length-capped, rendered
  as text (no HTML/Markdown) in v1.
* Phone numbers normalised server-side; search by exact normalised value only.

## 5. Files

Pre-signed PUT to a quarantine bucket → `finalize` → worker: verify size and SHA-256, sniff magic
bytes (JPEG/PNG/PDF only), strip EXIF / re-encode images, scan with ClamAV, then move to the private
bucket and mark `CLEAN`; otherwise `REJECTED`, with the reason kept on the file so the customer is
told what to send instead. Images are rebuilt from their own segments only: what a phone appends after
the picture (Samsung's trailer, a second HDR or depth image) is left behind, and a JPEG saved as .png
(or the reverse) is stored as what it is; a PDF never passes as an image. Without ClamAV
(`MALWARE_SCANNER=strict`, serverless), customers send PDFs only as payment receipts or dispute
evidence, and the inspection refuses any with scripts, actions, attached files or hidden archives.
Downloads: pre-signed GET (60 s), separate
content domain, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`. Object keys are
random; buckets block public access; SSE with KMS keys.

## 6. Data protection

| Data class | Examples | Protection |
|---|---|---|
| Secret | PIN/password hashes, OTP hashes, TOTP secrets, provider credentials, JWT keys | Never leave server; hashes only or envelope-encrypted; secret manager; never logged |
| Restricted PII | ID document images/numbers, DOB, payout account numbers | Envelope encryption (field-level) + HMAC lookup column; access only with specific permissions; every read audited |
| Personal | Name, phone, address | DB encryption at rest; masked in UIs/logs (`+2519****4321`); visible to group organizers only as needed |
| Financial | Payments, ledger, payouts | Integrity controls (immutability, triggers), access by permission |
| Internal risk | Risk events, scores, recon details | Staff-only APIs; never in customer responses (DTO whitelist tests) |

* **In transit:** TLS 1.2+ (1.3 preferred) everywhere including internal service-to-DB and Redis;
  HSTS preload on public domains.
* **At rest:** encrypted volumes / managed DB encryption; backups encrypted with separate keys.
* **Envelope encryption:** per-field data keys wrapped by a KMS master key; key id stored with
  ciphertext to allow rotation.
* **Data minimisation:** no contacts upload, no location tracking; city-level IP geolocation for
  session list only.

## 7. Logging, audit and monitoring

* pino structured logs with a central redaction list (`pin`, `password`, `otp`, `code`, `token`,
  `refreshToken`, `authorization`, `cookie`, `documentNumber`, `accountIdentifier`, `rawBody`, phone
  → masked). A unit test feeds known secrets through every logger path and asserts absence.
* Sentry with `beforeSend` scrubbing, request bodies disabled for auth/payment routes.
* `audit_logs`: who/what/when/where/outcome for security-relevant and financial actions, including
  denied attempts and PII reads; hash-chained (`hash = SHA-256(prevHash || canonical(record))`);
  daily anchor hash exported to WORM storage so tampering is detectable. Writes take an advisory
  lock and update the one-row `audit_chain_head`, so a SERIALIZABLE transaction whose snapshot
  predates another audit write fails and retries instead of chaining onto an old row.
* Security alerts: spikes in OTP failures, refresh-token reuse, webhook signature failures, admin
  logins from new IPs, ledger drift, payout pauses.

## 8. Platform and infrastructure

* Containers: distroless/non-root images, read-only root FS, no shell in prod images, image signing
  (cosign) and scanning (Trivy) in CI.
* Kubernetes: NetworkPolicies (api → db/redis/object store/providers only; admin ingress separate),
  Pod Security "restricted", secrets via external secret operator.
* Database: private network only; separate roles (`app_runtime`, `app_migrator`, `app_readonly`);
  PITR; quarterly restore drills.
* Redis: auth + TLS, no public exposure, AOF persistence for queues.
* Rate limiting: WAF (L7, per-IP, bot rules) + application (per user/phone/route) in Redis.
* Dependencies: Renovate, `pnpm audit`/OSV scanning, lockfiles, pinned GitHub Actions by SHA.
* Secrets: none in repo (gitleaks pre-commit + CI), `.env.example` placeholders only.

## 9. Mobile app security (functional, not visual)

* Tokens in `flutter_secure_storage`; nothing sensitive in shared preferences or logs.
* Certificate pinning (public-key pins with backup pins) for the API domain.
* Root/jailbreak and emulator detection → risk signal sent to backend (not a hard block initially).
* Play Integrity / App Attest attestation on login (Phase 5) as a risk input.
* Screenshot blocking on PIN and payout-account screens (`FLAG_SECURE` / iOS equivalent).
* Release builds obfuscated (`--obfuscate --split-debug-info`), debug symbols uploaded to Sentry.

## 10. Security testing

See [13 — Testing strategy](13-testing-strategy.md#6-security-testing): authz matrix tests, SAST
(CodeQL), DAST (OWASP ZAP against staging), dependency and container scanning, webhook forgery
suite, external penetration test before any custodial go-live.
