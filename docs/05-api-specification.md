# 05 — API Specification (REST, `/api/v1`)

The machine-readable contract is generated from NestJS (`packages/api-contracts/openapi/openapi.v1.json`)
in Phase 2. This document is the design contract it must satisfy; reviewers check the generated
OpenAPI against it.

## 1. Conventions (apply to every endpoint)

| Topic | Rule |
|---|---|
| Base URL | `https://api.<domain>/api/v1`. Admin endpoints `/api/v1/admin/*` are served **only** through the internal ingress and require an `ADMIN`-audience token. |
| Auth | `Authorization: Bearer <access JWT>` (mobile, admin) or httpOnly cookie via the web BFF. Access token TTL 10 min. "Public" = no token. |
| Content | `application/json; charset=utf-8`. Errors: `application/problem+json` (see [04 §5](04-backend-module-architecture.md#5-error-model)). |
| Language | `Accept-Language: am | en` localises `detail` and server-rendered text. |
| Money | `{"amount": "1500.00", "currency": "ETB"}` — **decimal string with exactly 2 decimals**; regex `^(0|[1-9]\d{0,11})\.\d{2}$`. Server converts to santim. Clients never compute money; the server returns all derived amounts. |
| Dates | Instants: RFC 3339 UTC (`2026-12-12T07:00:00Z`). Business dates: `YYYY-MM-DD` (Addis Ababa). Responses add `…Ethiopian` display fields only where the server renders documents (receipts). |
| IDs | UUIDv7 strings. Human references (e.g. `EKB-7KQ2M9`) are separate fields. |
| Pagination | Cursor-based: `?limit=20&cursor=<opaque>`; `limit` 1–100. Response `{ "data": [...], "page": { "nextCursor": "…" | null, "limit": 20 } }`. Empty state = `data: []`, never 404. |
| Filtering/sorting | Explicit allow-listed query params per endpoint; unknown params → 400. |
| Idempotency | `Idempotency-Key: <uuid>` **required** on endpoints marked 🔑. Same key + same body → original response replayed; same key + different body → `409 IDEMPOTENCY_KEY_REUSED`; concurrent duplicate → `409 REQUEST_IN_PROGRESS`. Keys expire after 24h. |
| Concurrency | Mutable resources return `ETag`; `PATCH` requires `If-Match` → `412 PRECONDITION_FAILED` on mismatch. |
| Async operations | Commands that depend on a provider return `202 Accepted` with a resource whose `status` the client polls (`GET`) or learns via push. |
| Allowed actions | Resources include `allowedActions: string[]` computed by backend policy (e.g. `["PAY","DISPUTE"]`). Display hint only; the server re-authorises every command. |
| Step-up | Endpoints marked 🔒 need a session with `stepUpAt` within 5 min (`POST /auth/step-up`), else `401 STEP_UP_REQUIRED`. |
| Rate limits | Defaults: 120 req/min per user, 30 req/min per IP unauthenticated. Tighter per-endpoint limits listed below. `429` with `Retry-After`. |
| Common errors | `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`, `401 TOKEN_EXPIRED`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 CONFLICT`/specific, `412 PRECONDITION_FAILED`, `422 BUSINESS_RULE_VIOLATION`/specific, `429 RATE_LIMITED`, `503 PROVIDER_UNAVAILABLE`. Listed per endpoint only when specific. |

Permission keys are defined in [11 — Authorization matrix](11-authorization-matrix.md). "Group role"
means the caller's membership role in the target group (`ORGANIZER`, `GROUP_ADMIN`, `MEMBER`).

---

## 2. Authentication (`AuthModule`)

### `POST /auth/register` — start registration
* **Auth:** public · limit 3/phone/h, 10/IP/h
* **Request:** `{ phone: string, locale?: "am"|"en", device: { installationId, platform, model?, osVersion?, appVersion? } }`
* **Response 202:** `{ challengeId, expiresAt, resendAvailableAt }`
* **Validation:** phone normalises to `+2519XXXXXXXX` / `+2517XXXXXXXX` and matches configured prefixes.
* **Rules:** identical response whether or not the phone is registered (no account enumeration); for an existing account the SMS says "you already have an account". OTP: 6 digits, 5 min TTL, 5 attempts, HMAC-stored, never logged.
* **Errors:** `400 INVALID_PHONE_NUMBER`.

### `POST /auth/verify-otp`
* **Auth:** public · limit 10/challenge, 30/IP/h
* **Request:** `{ challengeId, code: "^\d{6}$" }`
* **Response 200:** `{ continuationToken, purpose, expiresAt }` — a 5-min, single-use token bound to the challenge purpose (`REGISTRATION`, `LOGIN_NEW_DEVICE`, `PIN_RESET`). A token is only accepted by the step for its own purpose.
* **Rules:** constant-time compare; attempt counter incremented before compare; challenge consumed on success.
* **Errors:** `400 OTP_INVALID` (with `attemptsRemaining`), `410 OTP_EXPIRED`, `423 OTP_ATTEMPTS_EXCEEDED`.

### `POST /auth/register/complete`
* **Auth:** `continuationToken` (purpose `REGISTRATION`)
* **Request:** `{ continuationToken, pin: "^\d{6}$", acceptedTermsVersion: string, acceptedPrivacyVersion: string }`
* **Response 201:** `{ user: UserSummary, tokens: { accessToken, accessTokenExpiresAt, refreshToken, refreshTokenExpiresAt } }`. The API always returns the refresh token in the body; the web app's Next.js server (BFF, Phase 6) moves it into an `HttpOnly` cookie so browser JavaScript never sees it.
* **Rules (token):** a validation failure (weak PIN, outdated terms) does not consume the continuation token; success does.
* **Validation:** PIN not in weak-PIN list (`123456`, repeated digits, DOB-like patterns when DOB known).
* **Rules:** creates `users` (ACTIVE, L0), `user_credentials` (argon2id), `CUSTOMER` role, trusted device, session.
* **Errors:** `409 PHONE_ALREADY_REGISTERED`, `422 WEAK_PIN`, `422 TERMS_VERSION_OUTDATED`.

### `POST /auth/login`
* **Auth:** public · limit 5/phone/15 min, 20/IP/15 min
* **Request:** `{ phone, pin, device: {...} }`
* **Response 200 (trusted device):** `{ tokens, user }` · **202 (new device):** `{ challengeId, reason: "NEW_DEVICE" }` → `POST /auth/verify-otp` → `POST /auth/login/device-verified { continuationToken }` → tokens.
* **Rules:** 5 wrong PINs → 30 min lock (exponential afterwards) + security notification; new-device login triggers `security.newDevicePayoutHoldHours` hold on payouts.
* **Errors:** `401 INVALID_CREDENTIALS` (generic), `423 ACCOUNT_LOCKED` (with `retryAt`), `403 ACCOUNT_SUSPENDED`.

### `POST /auth/refresh`
* **Auth:** refresh token (body for mobile, cookie for web) · limit 30/session/min
* **Response 200:** new `{ accessToken, refreshToken }` — old refresh token marked used.
* **Rules:** reuse of an already-used refresh token ⇒ revoke the whole session family, raise `RiskEvent(REFRESH_TOKEN_REUSE)`, notify user. Absolute session lifetime 30 days (mobile), 12 h (web), 8 h (admin).
* **Errors:** `401 REFRESH_TOKEN_INVALID`, `401 SESSION_REVOKED`.

### `POST /auth/logout` · `POST /auth/logout-all`
* **Auth:** bearer · **Response 204.** Revokes current session / all sessions except current (`logout-all` 🔒).

### `POST /auth/step-up`
* **Auth:** bearer · limit 5/15 min
* **Request:** `{ pin }` (customers) or `{ totp }` (staff) · **Response 200:** `{ stepUpExpiresAt }`
* **Errors:** `401 INVALID_CREDENTIALS`, `423 ACCOUNT_LOCKED`.

### `POST /auth/pin/reset` → `POST /auth/pin/reset/complete`
* **Auth:** public, OTP-driven · **Request:** `{ phone }` then `{ continuationToken, newPin }`
* **Rules:** if user has L2 KYC, reset also requires answering DOB + last 4 of ID; all sessions revoked; payout hold applied; security SMS sent.

### `GET /auth/sessions` · `DELETE /auth/sessions/:id` · `GET /auth/devices` · `DELETE /auth/devices/:id`
* **Auth:** bearer, own resources only · `DELETE` 🔒 · lists show device, platform, last seen, approximate location (city from IP), `current: boolean`.

### `POST /admin/auth/login` (staff)
* **Auth:** public **on internal ingress only** · limit 5/account/15 min
* **Request:** `{ email, password, totp }` · **Response 200:** tokens with `aud=admin`.
* **Rules:** password ≥ 14 chars checked against breached-password list; TOTP mandatory; IP allow-list; 8 h absolute session.

---

## 3. Users, profile, KYC, payout accounts

### `GET /users/me`
* **Auth:** bearer · **Response 200:** `{ id, phoneMasked, status, kycLevel, preferredLocale, profile: { givenName, fatherName, grandfatherName, displayName, dateOfBirth, address{…} }, roles: [..], capabilities: { canCreatePublicEkub, canOrganize, maxActiveGroups }, createdAt }`

### `PATCH /users/me`
* **Auth:** bearer, `If-Match` · **Request:** partial profile + `preferredLocale`
* **Rules:** once KYC ≥ L2, legal-name fields and DOB are locked (`422 FIELD_LOCKED_BY_VERIFICATION`); changes require re-verification.

### `POST /users/me/phone-change` 🔒 → `POST /users/me/phone-change/confirm`
* **Request:** `{ newPhone }` → OTP to *new* phone + SMS alert to *old* phone → `{ challengeId, code }`
* **Rules:** applies payout hold; existing payout accounts tied to old number move to `PENDING_COOLDOWN`.
* **Errors:** `409 PHONE_ALREADY_REGISTERED`.

### `POST /users/me/deletion-request` 🔒
* **Response 202:** `{ status: "PENDING", scheduledFor }` (14-day cooling-off, cancellable)
* **Errors:** `422 ACCOUNT_HAS_OPEN_OBLIGATIONS` with `blockingItems[]` (memberships, obligations, disputes, payouts).

### `GET /users/me/verification`
* **Response 200:** `{ currentLevel, latest: { id, status, targetLevel, submittedAt, decidedAt, rejectionReason: {code, message}, requiredDocuments[] } | null, history[] }` — never returns document images or numbers.

### `POST /users/me/verification` 🔑
* **Request:** `{ targetLevel: "L1_BASIC"|"L2_VERIFIED", documents: [{ type, fileId, documentNumber?, issuedOn?, expiresOn? }] }`
* **Rules:** files must be `CLEAN` and owned by caller; one open verification per user; document number HMAC checked for duplicates across users ⇒ `RiskEvent(DUPLICATE_ID)` and manual review (user sees normal "in review").
* **Response 201:** verification resource (`SUBMITTED`).
* **Errors:** `409 VERIFICATION_ALREADY_OPEN`, `422 FILE_NOT_READY`, `422 DOCUMENT_EXPIRED`.

### `POST /files/upload-intents`
* **Auth:** bearer · limit 20/h
* **Request:** `{ purpose: "KYC_DOCUMENT"|"DISPUTE_EVIDENCE"|"ATTESTATION_EVIDENCE", contentType, sizeBytes, sha256 }`
* **Response 201:** `{ fileId, uploadUrl, uploadHeaders, expiresAt }` (pre-signed PUT, 5 min)
* **Validation:** content types `image/jpeg|image/png|application/pdf`; max 10 MB; then `POST /files/:id/finalize` → scan job; status `PENDING → CLEAN|REJECTED`.

### `GET /users/me/payout-accounts` · `POST /users/me/payout-accounts` 🔒🔑 · `DELETE /users/me/payout-accounts/:id` 🔒
* **Request (POST):** `{ providerCode, accountIdentifier, accountHolderName, makeDefault }`
* **Response:** masked identifier, `status: PENDING_COOLDOWN`, `cooldownUntil`, `nameMatchStatus`.
* **Rules:** identifier encrypted; name compared to verified legal name; same identifier on another user ⇒ `RiskEvent`; cooldown 72 h; SMS alert.

---

## 4. Ekub groups (`EkubModule`, `MembershipModule`)

**Group resource (member view):**
```json
{
  "id": "…", "referenceCode": "EKB-7KQ2M9", "name": "…", "description": "…",
  "visibility": "PRIVATE", "status": "RECRUITING", "operatingMode": "TRACKING",
  "verificationStatus": "UNVERIFIED",
  "organizer": { "displayName": "…", "verified": true },
  "rules": {
    "version": 1, "contribution": {"amount":"1000.00","currency":"ETB"},
    "frequency": "WEEKLY", "maxMembers": 12, "numberOfRounds": 12, "startDate": "2027-01-05",
    "deadline": {"offsetDays": 2, "localTime": "18:00"}, "gracePeriodHours": 24,
    "payoutAllocationMethod": "PREDETERMINED_ROTATION", "shortfallPolicy": "BLOCK_UNTIL_SETTLED",
    "lateFee": {"type":"NONE"}, "minKycLevel": "L1_BASIC", "requiresJoinApproval": true,
    "membershipRequirements": {…}, "cancellationPolicy": {…}, "exitPolicy": {…},
    "agreement": {"locale":"am","text":"…","hash":"…"}
  },
  "payoutPerRound": {"amount":"12000.00","currency":"ETB"},
  "memberCount": 7, "myMembership": {"id":"…","role":"MEMBER","status":"CONFIRMED","position":3},
  "progress": {"currentRound": null, "roundsCompleted": 0},
  "allowedActions": ["VIEW_MEMBERS","EXIT"], "etag": "W/\"4\""
}
```

### `POST /ekubs` 🔑
* **Auth:** bearer, permission `ekub:create` (CUSTOMER with KYC ≥ L1; public requires `ekub:create_public` = ORGANIZER role + L2 + active plan)
* **Request:** `{ name, description?, visibility, operatingMode, rules: { contributionAmount, frequency, maxMembers, startDate, deadline{offsetDays, localTime}, gracePeriodHours, defaultAfterDays, payoutOffsetDays, payoutAllocationMethod, contributionCollector, shortfallPolicy, lateFee, minKycLevel, requiresJoinApproval, membershipRequirements, cancellationPolicy, exitPolicy, agreement{locale,text} } }`
* **Response 201:** group in `DRAFT` with rules v1 `DRAFT`; creator gets `ORGANIZER` membership (`PENDING_CONFIRMATION`).
* **Validation:** name 3–120; amount 10.00–(config max, e.g. 500,000.00); maxMembers 2–(plan limit); startDate ≥ today+1 (Addis); frequency enum; `numberOfRounds = maxMembers` (v1); late fee ≤ 10% (config); `operatingMode ≠ TRACKING` requires `CUSTODY_ENABLED`; `visibility = PUBLIC` requires `PUBLIC_EKUB_ENABLED`; `payoutAllocationMethod` excludes random draw by schema.
* **Rules:** plan entitlement `maxActiveGroups` enforced; agreement hash computed server-side.
* **Errors:** `403 KYC_LEVEL_INSUFFICIENT`, `403 PLAN_LIMIT_REACHED`, `422 OPERATING_MODE_NOT_AVAILABLE`, `422 PUBLIC_EKUB_DISABLED`.

### `GET /ekubs`
* **Auth:** bearer · **Query:** `role=ORGANIZER|MEMBER`, `status`, `limit`, `cursor` · **Response:** groups the caller belongs to (member view, no other members' data).

### `GET /ekubs/:id`
* **Auth:** bearer; caller must hold a live membership **or** a pending invitation/application (limited view) · non-members ⇒ `404`.

### `PATCH /ekubs/:id`
* **Auth:** group role `ORGANIZER` (or `GROUP_ADMIN` for description only), `If-Match`
* **Rules:** in `DRAFT`/`RECRUITING`: name, description and rules editable — *any* rules change while members are `CONFIRMED` resets their confirmation (they must re-accept the new agreement hash). After `READY`/`ACTIVE`: only name/description; financial fields ⇒ `422 RULES_LOCKED_USE_PROPOSAL`.

### `POST /ekubs/:id/submit`
* **Auth:** group `ORGANIZER` · **Response 200:** `status = RECRUITING` (private) or `PENDING_REVIEW` (public).
* **Rules:** rules validated as a whole; public groups enter compliance review queue.

### `POST /ekubs/:id/positions`
* **Auth:** group `ORGANIZER` · **Request:** `{ assignments: [{ membershipId, position }] }` (ORGANIZER_MANAGED) or `{ method: "PREDETERMINED_ROTATION", order: "JOIN_ORDER" }`
* **Rules:** allowed until activation; every confirmed member must acknowledge final order (members re-confirm); public groups: organizer may not take position 1 or 2 unless `ekub.organizer_early_position_allowed` (default false, fraud control).
* **Errors:** `422 POSITIONS_INCOMPLETE`, `422 POSITION_CONFLICT`.

### `POST /ekubs/:id/activate` 🔑
* **Auth:** group `ORGANIZER`
* **Rules:** preconditions: status `READY`; membership count = maxMembers; all members `CONFIRMED` with current agreement hash; positions complete and acknowledged; each member meets `minKycLevel`; startDate not in the past; custodial modes: every member has an active payout account. Activation (SERIALIZABLE): rules → `ACTIVE`, positions locked, all rounds + obligations generated, ledger accounts created, group → `ACTIVE`.
* **Response 200:** group with `rounds[]` summary.
* **Errors:** `422 ACTIVATION_PRECONDITION_FAILED` with `failedChecks[]`.

### `POST /ekubs/:id/cancel` 🔑
* **Auth:** group `ORGANIZER` before activation; after activation only via `ApprovalRequest(GROUP_TERMINATION)` by staff (`ekub:terminate`) with wind-down plan.
* **Errors:** `422 GROUP_ALREADY_ACTIVE`.

### `POST /ekubs/:id/rule-changes` 🔑
* **Auth:** group `ORGANIZER` · **Request:** `{ changes: {…partial rules…}, reason, consentRequirement? }`
* **Rules:** only on `ACTIVE` groups; financial fields (amount, frequency, rounds, allocation, shortfall, fees) require `UNANIMOUS`; schedule-only shifts may be `SUPERMAJORITY` (config). Changes apply to *future* rounds only. 7-day expiry.
* **Response 201:** proposal resource. **Errors:** `409 PROPOSAL_ALREADY_OPEN`.

### `POST /rule-changes/:id/consent` 🔑
* **Auth:** active member of the group · **Request:** `{ decision: "ACCEPT"|"REJECT", agreementHash }` (hash of the proposed version the member saw)
* **Errors:** `409 ALREADY_DECIDED`, `422 AGREEMENT_HASH_MISMATCH`, `410 PROPOSAL_CLOSED`.

### `GET /ekubs/:id/members`
* **Auth:** live member of the group · **Response:** `[{ membershipId, displayName, role, status, position, joinedAt, standing: "GOOD"|"LATE"|"DEFAULTED" }]`
* **Rules:** members see display names and standing only; phone numbers visible only to group `ORGANIZER`/`GROUP_ADMIN` and masked except last 4 unless member opted in. Payment details of others never shown.

### `POST /ekubs/:id/members/me/confirm`
* **Auth:** caller's membership in `PENDING_CONFIRMATION` · **Request:** `{ agreementHash }` · **Rules:** must equal current rules hash; group may move to `READY` when full.

### `PATCH /ekubs/:id/members/:membershipId`
* **Auth:** group `ORGANIZER` · **Request:** `{ role: "GROUP_ADMIN"|"MEMBER" }` · **Rules:** exactly one ORGANIZER; GROUP_ADMIN cannot approve payouts.

### `DELETE /ekubs/:id/members/:membershipId` 🔑
* **Auth:** group `ORGANIZER`/`GROUP_ADMIN` · **Request:** `{ reasonCode, note }`
* **Rules:** before activation: allowed. After activation: only per `exitPolicy` (e.g. after `DEFAULTED`), requires dispute-free state, and uses the substitution flow (`D-17`). Removed member's confirmed contributions are never deleted.

### `POST /ekubs/:id/exit` 🔑
* **Auth:** self · before activation: immediate · after activation: creates exit request handled per `exitPolicy` (default: not allowed without substitute). **Errors:** `422 EXIT_NOT_PERMITTED_BY_POLICY`.

### `GET /ekubs/:id/announcements` · `POST /ekubs/:id/announcements`
* **Auth:** member (GET); group `ORGANIZER`/`GROUP_ADMIN` (POST) · **Request:** `{ title ≤200, body ≤5000 }` · limit 10/day/group · triggers push to members.

---

## 5. Invitations (`InvitationModule`)

### `POST /ekubs/:id/invitations` 🔑
* **Auth:** group `ORGANIZER`/`GROUP_ADMIN`; group in `DRAFT`/`RECRUITING`
* **Request:** `{ channel: "LINK"|"CODE"|"DIRECT", phone? (DIRECT), maxUses? (1–50, LINK/CODE), expiresInHours? (1–336, default 72) }`
* **Response 201:** `{ id, channel, status, expiresAt, maxUses, link?: "https://…/i/<token>", code?: "K7Q2-M9XB" }` — token/code shown **once**; stored hashed.
* **Rules:** DIRECT to an unregistered phone sends an SMS invite; capacity-aware (outstanding invites may exceed capacity but acceptance checks capacity).
* **Errors:** `422 GROUP_NOT_RECRUITING`.

### `GET /ekubs/:id/invitations` · `DELETE /invitations/:id`
* **Auth:** group `ORGANIZER`/`GROUP_ADMIN` · revocation is immediate.

### `POST /invitations/preview`
* **Auth:** bearer · limit 10/min/user, 50/day/user (code brute-force protection)
* **Request:** `{ token? | code? }` · **Response 200:** limited group preview (name, organizer display name, rules summary, agreement, capacity left) — enough to decide.
* **Errors:** `404 INVITATION_NOT_FOUND` (also for expired/revoked to avoid oracle), `410 INVITATION_EXPIRED` only for DIRECT invites addressed to the caller.

### `POST /invitations/accept` 🔑  *(replaces the brief's `POST /ekubs/:id/join`, see [18](18-architecture-review.md))*
* **Auth:** bearer, KYC ≥ group `minKycLevel`
* **Request:** `{ token? | code?, agreementHash }`
* **Response 201:** membership (`PENDING_CONFIRMATION` if `requiresJoinApproval`, else `CONFIRMED`).
* **Rules:** capacity check under group row lock; DIRECT invites must match caller's phone.
* **Errors:** `409 ALREADY_MEMBER`, `409 GROUP_FULL`, `403 KYC_LEVEL_INSUFFICIENT`.

---

## 6. Public discovery and applications (`DiscoveryModule`, `MembershipModule`)

### `GET /discovery/ekubs`
* **Auth:** bearer (customers; public browsing without account is open decision D-03b) · limit 60/min · cached 30 s
* **Query:** `q` (name, ≤ 60 chars), `minAmount`, `maxAmount`, `frequency`, `startsAfter`, `startsBefore`, `hasCapacity=true`, `verifiedOnly`, `sort = startDate|amount|-createdAt|capacity`, `limit`, `cursor`
* **Response:** `[{ id, referenceCode, name, description, contribution, frequency, maxMembers, availableSlots, startDate, payoutPerRound, organizer: { displayName, verified, groupsCompleted }, verificationStatus, minKycLevel }]`
* **Rules:** served from `ekub_discovery_view` (only `PUBLIC` + `RECRUITING` + `VERIFIED` groups); response DTO is a strict whitelist — no member identities, no risk data, no organizer phone.

### `GET /discovery/ekubs/:id` · `GET /discovery/ekubs/:id/eligibility`
* **Eligibility response:** `{ eligible: boolean, checks: [{ code: "KYC_LEVEL", passed: false, message }] }` — only user-actionable checks; internal risk blocks are reported as generic `NOT_ELIGIBLE_CONTACT_SUPPORT`.

### `POST /ekubs/:id/applications` 🔑
* **Auth:** bearer · limit 10/day/user
* **Request:** `{ message? ≤1000, agreementHash }`
* **Response 201:** application `SUBMITTED` (or `WAITLISTED` with `waitlistPosition` if full).
* **Rules:** eligibility evaluated and snapshotted; max open applications per user (config, default 5); applicant's active group count limit.
* **Errors:** `409 APPLICATION_ALREADY_OPEN`, `409 ALREADY_MEMBER`, `422 NOT_ELIGIBLE`.

### `GET /ekubs/:id/applications`
* **Auth:** group `ORGANIZER`/`GROUP_ADMIN` · **Query:** `status`, `cursor` · **Response:** applicant display name, KYC level, verified badge, groups completed count, application message, submitted time. No phone until approved.

### `GET /users/me/applications`

### `POST /applications/:id/approve` 🔑 · `POST /applications/:id/reject`
* **Auth:** group `ORGANIZER`/`GROUP_ADMIN` · **Request (reject):** `{ reasonCode, note? }`
* **Rules:** approve re-checks eligibility + capacity under lock; creates membership `PENDING_CONFIRMATION`; when full, remaining open applications become `WAITLISTED`.
* **Errors:** `409 APPLICATION_NOT_PENDING`, `409 GROUP_FULL`, `422 APPLICANT_NO_LONGER_ELIGIBLE`.

### `POST /applications/:id/withdraw`
* **Auth:** applicant · **Errors:** `409 APPLICATION_NOT_PENDING`.

---

## 7. Rounds (`RoundsModule`)

### `GET /ekubs/:id/rounds`
* **Auth:** live member · **Response:** `[{ id, roundNumber, status, startsAt, contributionDeadline, graceEndsAt, scheduledPayoutAt, recipient: { membershipId, displayName }, expectedPool, collected, settledCount, outstandingCount }]`

### `GET /rounds/:id`
* **Auth:** live member · adds `obligations[]` summary (per member: display name, status, settledAt) — amounts are uniform so no individual payment details leak.

### ~~`POST /ekubs/:id/rounds`~~ — not provided
Rounds are generated by the system at activation from the frozen rules. Manual creation would let an
organizer change the schedule without consent. Schedule changes go through
`POST /ekubs/:id/rule-changes`. Staff can suspend/resume a round: `POST /admin/rounds/:id/suspend|resume` (🔒, audited).

---

## 8. Contributions (`ContributionsModule`)

**Obligation resource:**
```json
{
  "id": "…", "group": {"id":"…","name":"…"}, "roundNumber": 3, "status": "DUE",
  "amountDue": {"amount":"1000.00","currency":"ETB"}, "lateFeeDue": {"amount":"0.00","currency":"ETB"},
  "totalDue": {"amount":"1000.00","currency":"ETB"},
  "dueAt": "2027-01-19T15:00:00Z", "graceEndsAt": "2027-01-20T15:00:00Z", "isLate": false,
  "operatingMode": "TRACKING",
  "settlement": null,
  "paymentOptions": [{"providerCode":"…","displayName":"…","customerFee":{"amount":"0.00","currency":"ETB"}}],
  "allowedActions": ["RECORD_OFF_PLATFORM_PAYMENT"]
}
```

### `GET /contributions`
* **Auth:** bearer · **Query:** `status`, `groupId`, `dueBefore`, `cursor` · own obligations only.

### `GET /contributions/:id`
* **Auth:** obligation owner, or group `ORGANIZER`/`GROUP_ADMIN`.

### `POST /contributions/:id/pay` 🔑 *(custodial modes)*
* **Auth:** obligation owner
* **Request:** `{ providerCode, payerAccount?: string (e.g. wallet MSISDN for push), returnUrl? (web) }`
* **Response 202:** `{ paymentId, status: "PENDING_PROVIDER", nextAction: { type: "REDIRECT"|"USSD_PUSH"|"APP_SWITCH", url?, instructions }, expiresAt }`
* **Rules:** obligation must be `DUE`/`OVERDUE` (or `SCHEDULED` if early payment allowed by rules); amount and fee computed **server-side** (client sends no amount); obligation → `PROCESSING`; one active collection per obligation (DB-enforced).
* **Errors:** `409 OBLIGATION_ALREADY_SETTLED`, `409 PAYMENT_ALREADY_IN_PROGRESS` (returns existing `paymentId`), `422 OPERATING_MODE_TRACKING`, `503 PROVIDER_UNAVAILABLE`.

### `POST /contributions/:id/off-platform` 🔑 *(TRACKING mode)*
* **Auth:** obligation owner
* **Request:** `{ method: "CASH"|"MOBILE_MONEY_P2P"|"BANK_TRANSFER"|"OTHER", paidAt, externalReference? ≤200, evidenceFileId? }`
* **Response 201:** contribution `PENDING_ATTESTATION` with `awaiting: ["RECIPIENT"]`.
* **Rules:** recipient = round's payout recipient (or organizer if the group designates the organizer as collector — rules field). Confirmed only when the counterparty attests `CONFIRM`. Never counted as settled before that.
* **Errors:** `409 OBLIGATION_ALREADY_SETTLED`, `409 SETTLEMENT_ALREADY_PENDING`.

### `POST /contribution-records/:id/attest` 🔑
* **Auth:** designated counterparty (recipient or collector)
* **Request:** `{ decision: "CONFIRM"|"DENY", note? }`
* **Rules:** CONFIRM ⇒ contribution `CONFIRMED`, obligation `SETTLED`, TRACKING-book journal posted, receipt generated. DENY ⇒ contribution `REJECTED`, obligation back to `DUE/OVERDUE`, both parties prompted to open a dispute. Attestations after 7 days auto-escalate to the organizer (organizer may attest as tie-breaker only if not the payer).

### `GET /ekubs/:id/contributions`
* **Auth:** group `ORGANIZER`/`GROUP_ADMIN` · **Query:** `roundNumber`, `status`, `cursor` · outstanding/settled per member.

### `GET /contributions/:id/receipt`
* **Auth:** owner/organizer · **Response:** receipt JSON (+ `?format=pdf`) with receipt number, Gregorian and Ethiopian dates, evidence class, provider reference (masked), ledger transaction id.

---

## 9. Payments (`PaymentsModule`)

### `POST /payments/initiate` 🔑
* **Auth:** bearer · **Request:** `{ purpose: "SUBSCRIPTION", invoiceId, providerCode }` — contributions use `POST /contributions/:id/pay`, which calls the same service.
* **Response 202:** as above.

### `GET /payments/:id`
* **Auth:** payer, or staff with `transactions:read` · **Response:** `{ id, reference, purpose, status, amount, customerFee, total, provider, createdAt, verifiedAt, failure: {code, message}|null }`. `SUCCEEDED` appears only after server-side verification.

### `POST /payments/:id/refresh-status`
* **Auth:** payer · limit 6/min · triggers a provider status query (never trusts client claims) · **Response 200:** payment.

### `POST /payments/webhooks/:provider`
* **Auth:** provider signature (per adapter: HMAC/RSA), optional IP allow-list, TLS · no bearer · limit 600/min/provider
* **Request:** provider-specific raw body (stored encrypted before parsing)
* **Response:** `200` as soon as the raw webhook is durably stored (even duplicates); `401` only when signature verification fails (recorded as `SIGNATURE_INVALID` + `RiskEvent(WEBHOOK_FORGERY)`).
* **Rules:** processing is asynchronous; success requires a confirming provider status query; out-of-order events cannot move a payment backwards. See [09](09-payment-integration.md).

---

## 10. Payouts (`PayoutsModule`)

### `GET /rounds/:id/payout-eligibility`
* **Auth:** group `ORGANIZER`/`GROUP_ADMIN`, or staff `payouts:read`
* **Response:** `{ eligible, recipient, amount, checks: [{ code, passed, detail }] }` — checks: `ROUND_COLLECTION_COMPLETE`, `SHORTFALL_POLICY_SATISFIED`, `RECIPIENT_IN_GOOD_STANDING`, `RECIPIENT_NOT_PREVIOUSLY_PAID`, `RECIPIENT_KYC_LEVEL`, `PAYOUT_ACCOUNT_ACTIVE` (custodial), `NO_BLOCKING_DISPUTE`, `NO_BLOCKING_RISK_HOLD`, `POOL_BALANCE_SUFFICIENT` (ledger), `SCHEDULED_DATE_REACHED`.

### `POST /payouts` 🔑
* **Auth:** group `ORGANIZER` (maker). In custodial modes the round scheduler (system actor) may also create the request when the round becomes eligible; `FINANCE_OPERATOR` may create one for operational recovery.
* **Request:** `{ roundId }` — amount and recipient derived server-side.
* **Response 201:** payout request `PENDING_APPROVAL` with `eligibilitySnapshot`, `requiredApprovals`.
* **Rules:** not used when `contributionCollector = RECIPIENT_DIRECT` (TRACKING mode where members pay the recipient directly — the round completes when every contribution is attested). For `contributionCollector = ORGANIZER` (TRACKING) the request goes straight to `EXECUTING` and waits for the recipient's `confirm-receipt`: organizer declaration + recipient confirmation are the two independent parties.
* **Errors:** `422 PAYOUT_NOT_ELIGIBLE` (+ failed checks), `409 PAYOUT_ALREADY_REQUESTED`.

### `POST /payouts/:id/approve` 🔑🔒 *(custodial modes only)*
* **Auth:** staff `payouts:approve` (`FINANCE_APPROVER`). Group organizers cannot approve platform disbursements.
* **Request:** `{ note? }` · **Rules:** approver ≠ requester ≠ recipient (DB trigger); eligibility re-evaluated at approval; amounts above `payout.dualApprovalThreshold` need 2 distinct approvers. Final approval enqueues execution — it does **not** mark the payout completed.
* **Response 200:** request `APPROVED` (or still `PENDING_APPROVAL` awaiting 2nd approver).
* **Errors:** `403 MAKER_CHECKER_VIOLATION`, `422 PAYOUT_NO_LONGER_ELIGIBLE`, `409 ALREADY_DECIDED`.

### `POST /payouts/:id/reject` 🔒 · `POST /payouts/:id/cancel`
* Reject: approvers; cancel: requester before any approval.

### `GET /payouts/:id` · `GET /ekubs/:id/payouts`
* **Auth:** recipient, group `ORGANIZER`/`GROUP_ADMIN`, staff `payouts:read` · shows request, approvals (approver role, not identity, for customers), attempts with status, provider reference masked.

### `POST /payouts/:id/confirm-receipt` 🔑 *(TRACKING mode)*
* **Auth:** recipient only · **Request:** `{ receivedAmount, receivedAt, method }` · **Rules:** must equal expected amount or open a dispute automatically; confirmation posts the TRACKING-book payout journal and completes the round.

---

## 11. Disputes (`DisputesModule`)

| Endpoint | Auth | Request → Response | Rules / errors |
|---|---|---|---|
| `POST /disputes` 🔑 | bearer; must be party to referenced object | `{ category, description ≤5000, groupId?, roundId?, contributionId?, paymentId?, payoutId?, evidenceFileIds[] ≤10 }` → 201 dispute `OPEN` with `referenceCode`, `slaDueAt` | Reference must be visible to caller; limit 5 open per user; `409 DUPLICATE_OPEN_DISPUTE` for same object |
| `GET /disputes` | bearer (own) | `status`, `cursor` → list | Staff use `/admin/disputes` |
| `GET /disputes/:id` | raiser, other named party, staff | → dispute + `PARTICIPANTS` notes + evidence metadata | Internal notes never returned to customers |
| `POST /disputes/:id/evidence` | raiser/party | `{ fileId, description? }` → 201 | File must be `CLEAN`, owned by caller |
| `POST /disputes/:id/messages` | raiser/party | `{ body }` → 201 note (`PARTICIPANTS`) | |
| `POST /disputes/:id/withdraw` | raiser | → 200 `CLOSED` | Only before `RESOLVED` |

---

## 12. Notifications, devices

| Endpoint | Auth | Request → Response | Rules |
|---|---|---|---|
| `GET /notifications` | bearer | `cursor`, `unreadOnly` → in-app notifications | |
| `POST /notifications/:id/read` · `POST /notifications/read-all` | bearer | → 204 | |
| `GET /users/me/notification-preferences` · `PUT …` | bearer | `[{ category, channel, enabled }]` | `SECURITY` and `PAYMENT` SMS cannot be disabled |
| `PUT /devices/current/push-token` | bearer | `{ fcmToken }` → 204 | Token unique per device; stale tokens pruned on FCM `UNREGISTERED` |

## 13. Subscriptions and invoices

| Endpoint | Auth | Request → Response | Rules / errors |
|---|---|---|---|
| `GET /subscription-plans` | bearer | → active plans with price, interval, limits | |
| `GET /subscriptions/me` | bearer | → current subscription + entitlements | |
| `POST /subscriptions` 🔑 | bearer, KYC ≥ L2 for paid tiers | `{ planId }` → 201 subscription `PENDING` + invoice `OPEN` → pay via `/payments/initiate` | Activates only after verified payment; `409 SUBSCRIPTION_ALREADY_ACTIVE` |
| `POST /subscriptions/me/cancel` 🔒 | bearer | `{ atPeriodEnd: true }` → 200 | Downgrade checks: active groups over free limit keep running; no new groups |
| `GET /invoices` · `GET /invoices/:id` | owner | → invoices (`?format=pdf`) | |

## 14. Organizer

| Endpoint | Auth | Response |
|---|---|---|
| `GET /organizer/dashboard` | `ORGANIZER` of ≥1 group | Per group: status, current round, collected vs expected, outstanding count, upcoming payout, open applications, open disputes |
| `GET /organizer/ekubs/:id/outstanding` | group `ORGANIZER`/`GROUP_ADMIN` | Overdue/defaulted obligations with member display name, days late |
| `GET /organizer/ekubs/:id/activity` | same | Group activity feed (membership, round, payout, announcement events) |
| `POST /organizer/ekubs/:id/reports` | same + plan entitlement | `{ type: "CONTRIBUTION_STATEMENT"|"ROUND_SUMMARY"|"MEMBER_STANDING", format: "CSV"|"PDF" }` → 202 `{ reportId }`; `GET /organizer/reports/:id` → `{ status, downloadUrl? }` |

## 15. Administration (`/admin/*`, internal ingress, `aud=admin`)

All admin endpoints: staff token, permission check, audit-logged (including reads of PII), and
sensitive actions 🔒 require TOTP step-up. Lists are cursor-paginated with filters.

| Endpoint | Permission | Notes |
|---|---|---|
| `GET /admin/users` · `GET /admin/users/:id` | `users:read` | Search by phone (exact, normalised), reference, status. PII unmasked only with `users:read_pii` (audited) |
| `POST /admin/users/:id/suspend` · `/reinstate` 🔒 | `users:suspend` | Reason code required; revokes sessions |
| `POST /admin/users/:id/roles` 🔒 | `roles:request_grant` | Creates `ApprovalRequest(ROLE_GRANT)`; second admin with `roles:approve` executes |
| `GET /admin/kyc/queue` · `POST /admin/kyc/:id/claim` | `kyc:review` | Queue by SLA; claim prevents double review |
| `GET /admin/kyc/:id/documents/:docId/view-url` | `kyc:view_documents` | 60-s pre-signed URL; audited |
| `POST /admin/kyc/:id/approve` · `/reject` · `/request-info` 🔒 | `kyc:decide` | Reviewer ≠ submitter; reason codes |
| `GET /admin/groups` · `GET /admin/groups/:id` | `groups:read` | Full view incl. members |
| `POST /admin/groups/:id/verify` · `/revoke-verification` 🔒 | `groups:verify` | Public listing gate |
| `POST /admin/groups/:id/suspend` · `/resume` 🔒 | `groups:suspend` | Suspends rounds/payout execution |
| `POST /admin/rounds/:id/suspend` · `/resume` 🔒 | `rounds:suspend` | |
| `GET /admin/transactions` · `/:id` | `transactions:read` | Payments with events + webhooks (raw body requires `transactions:read_raw`) |
| `POST /admin/payments/:id/resolve` 🔒 | `payments:resolve` | For `NEEDS_REVIEW`; resolution backed by provider evidence; ledger effects via approval |
| `GET /admin/payouts` · `/:id` | `payouts:read` | |
| `POST /admin/payouts/:id/approve` · `/reject` 🔒 | `payouts:approve` | Same rules as §10 |
| `POST /admin/payouts/:id/retry` 🔒 | `payouts:execute` | Only from `FAILED` with provider confirmation of non-payment |
| `GET /admin/disputes` · `POST /admin/disputes/:id/assign` · `/notes` · `/escalate` · `/resolve` · `/block-payout` 🔒 | `disputes:*` | Resolution requires reason + outcome; refunds create `RefundRequest` |
| `GET /admin/refunds` · `POST /admin/refunds/:id/approve` 🔒 | `refunds:approve` | Maker-checker |
| `GET /admin/reconciliation/runs` · `/records` · `POST /admin/reconciliation/records/:id/resolve` 🔒 | `recon:*` | Adjustments via `ApprovalRequest(LEDGER_ADJUSTMENT)` |
| `GET /admin/ledger/accounts` · `/trial-balance` · `/transactions/:id` | `ledger:read` | |
| `POST /admin/ledger/adjustments` 🔒 | `ledger:request_adjustment` | Creates approval request; executed by `ledger:approve_adjustment` |
| `GET /admin/fee-schedules` · `POST` · `POST /:id/submit` | `fees:manage` | Activation requires `legalApprovalRef` + approval |
| `GET /admin/subscriptions` · `GET /admin/plans` · `POST /admin/plans` | `subscriptions:manage` | New plan = new version |
| `GET /admin/risk-events` · `PATCH /admin/risk-events/:id` | `risk:read` / `risk:action` | |
| `GET /admin/audit-logs` | `audit:read` | Filter actor/resource/action/time; export audited |
| `GET /admin/config` · `PUT /admin/config/:key` 🔒 | `config:read` / `config:request_change` | Sensitive keys → approval request |
| `GET /admin/approval-requests` (`?scope=TO_DECIDE\|ASKED_BY_ME`) | `approvals:read` (every staff role) | Shows what the caller may decide and what they asked for (all of it with `audit:read`), each with `whoDecides` and `youCanDecide` |
| `POST /admin/approval-requests/:id/decide` 🔒 | `approvals:decide` + permission for the type | Approver ≠ requester |
| `POST /admin/reports` · `GET /admin/reports/:id` | `reports:generate` | Async, read replica |

## 16. Health and operations (no `/api/v1` prefix)

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /health/live` | none (cluster-internal) | Process up |
| `GET /health/ready` | none (cluster-internal) | DB, Redis reachable; migrations at expected version |
| `GET /metrics` | cluster-internal only | Prometheus metrics |
