# 04 — Backend Module Architecture (NestJS)

## 1. Module map

Each module owns its tables. Other modules reach that data only through the owner's exported
service. Arrows show allowed synchronous calls; dashed arrows are asynchronous domain events via the
outbox.

```mermaid
flowchart TB
  subgraph Foundation
    AUTH[AuthModule]
    USERS[UsersModule]
    ACL[AccessControlModule<br/>roles + permissions]
    IDV[IdentityModule<br/>KYC]
    FILES[FilesModule]
    AUDIT[AuditModule]
    RISK[RiskModule]
  end
  subgraph Ekub Engine
    EKUB[EkubModule<br/>groups + rules]
    MEM[MembershipModule]
    INV[InvitationModule]
    DISC[DiscoveryModule]
    ROUNDS[RoundsModule<br/>lifecycle orchestration]
  end
  subgraph Financial Engine
    CONTRIB[ContributionsModule]
    PAY[PaymentsModule<br/>provider adapters, webhooks]
    LEDGER[LedgerModule]
    PAYOUT[PayoutsModule]
    RECON[ReconciliationModule]
    SUBS[SubscriptionsModule<br/>plans, invoices, fees]
  end
  subgraph Operations
    NOTIF[NotificationsModule]
    DISP[DisputesModule]
    ORG[OrganizerModule<br/>facade + reports]
    ADMIN[AdminModule<br/>facade]
    REPORTS[ReportsModule]
  end

  AUTH --> USERS
  AUTH --> ACL
  IDV --> USERS
  IDV --> FILES
  EKUB --> ACL
  MEM --> EKUB
  INV --> MEM
  DISC --> EKUB
  ROUNDS --> EKUB
  ROUNDS --> MEM
  CONTRIB --> ROUNDS
  CONTRIB --> PAY
  CONTRIB --> LEDGER
  PAYOUT --> ROUNDS
  PAYOUT --> PAY
  PAYOUT --> LEDGER
  RECON --> PAY
  RECON --> LEDGER
  SUBS --> PAY
  SUBS --> LEDGER
  ORG --> EKUB
  ORG --> REPORTS
  ADMIN --> REPORTS
  DISP --> FILES

  PAY -. payment.succeeded / failed .-> CONTRIB
  PAY -. disbursement.confirmed / failed .-> PAYOUT
  CONTRIB -. obligation.settled .-> ROUNDS
  ROUNDS -. round.* .-> NOTIF
  PAYOUT -. payout.* .-> NOTIF
  MEM -. membership.* .-> NOTIF
  DISP -. dispute.blocking .-> PAYOUT
```

`AuditModule`, `RiskModule`, `NotificationsModule` (producer side) are injectable everywhere; they
are leaf dependencies and import no business modules.

## 2. Module responsibilities

| Module | Owns (tables) | Responsibilities | Key public service methods |
|---|---|---|---|
| **Auth** | sessions, refresh_tokens, otp_challenges, devices, user_credentials | Registration, OTP, PIN, login, refresh rotation + reuse detection, logout, step-up, staff password+TOTP, device trust | `startRegistration`, `verifyOtp`, `login`, `refresh`, `logout`, `stepUp`, `revokeSessions` |
| **Users** | users, user_profiles, notification_preferences | Profile, locale, phone change, suspension, deletion requests and anonymisation | `getMe`, `updateProfile`, `requestDeletion`, `suspend`, `reinstate` |
| **AccessControl** | roles, permissions, role_permissions, user_roles | Platform RBAC, permission resolution (cached per session), group-scoped role evaluation via `PolicyService` | `can(principal, action, resource)`, `grantRole` (via approval), `revokeRole` |
| **Identity** | identity_verifications, verification_documents, verification_reviews | KYC submission, review queue, approve/reject/request-info, re-verification, KYC level updates, provider adapter port (Fayda etc.) | `submit`, `claimForReview`, `approve`, `reject`, `currentLevel` |
| **Files** | file_objects | Upload intents (pre-signed PUT), MIME sniffing, size limits, malware scan job, pre-signed GET with authz + audit | `createUploadIntent`, `finalizeUpload`, `getDownloadUrl` |
| **Ekub** | ekub_groups, ekub_rules, rule_change_proposals, rule_change_consents, announcements | Group CRUD, rules validation, publish-for-review, verification badge, rule versioning and consent workflow, cancellation | `createGroup`, `updateDraft`, `submitForReview`, `proposeRuleChange`, `recordConsent`, `cancel` |
| **Membership** | memberships, membership_events, payout_positions, membership_applications | Join via invitation/application, agreement acceptance, roles within group, removal/exit/substitution per policy, waitlist, position assignment | `apply`, `approveApplication`, `confirmAgreement`, `assignPositions`, `remove`, `exit` |
| **Invitation** | invitations | Link/code/direct invites, expiry, max uses, revoke, accept | `createInvitation`, `resolveCode`, `accept`, `revoke` |
| **Discovery** | `ekub_discovery_view` (read model) | Public listing/search/filter/sort with strict DTO whitelist; eligibility pre-check for the caller | `search`, `getPublicGroup`, `eligibility` |
| **Rounds** | rounds (+ group lifecycle orchestration) | Activation, round generation, opening/closing collection, overdue/default marking, payout eligibility trigger, round completion, group completion | `activateGroup`, `openRound`, `evaluateRound`, `completeRound` |
| **Contributions** | contribution_obligations, contributions, contribution_attestations | Obligation generation, pay command (delegates to Payments), off-platform attestation flow, settlement on verified events, late fees, waivers (via approval), receipts | `listMine`, `initiatePayment`, `recordOffPlatform`, `attest`, `settleFromPayment` |
| **Payments** | payment_providers, payment_transactions, payment_transaction_events, payment_webhooks | Provider adapter registry, initiation, webhook intake + signature verification, status polling, state machine, refunds execution | `initiateCollection`, `initiateDisbursement`, `ingestWebhook`, `pollStatus`, `refund` |
| **Ledger** | ledger_accounts, ledger_transactions, ledger_entries, ledger_account_balances | Chart of accounts, posting API (balanced, idempotent), reversals, balances, trial balance, integrity check | `post(journal)`, `reverse(txnId)`, `balanceOf(account)`, `trialBalance(book)` |
| **Payouts** | payout_requests, payout_approvals, payouts | Eligibility evaluation, request (maker), approvals (checker, step-up), execution, confirmation, failure/retry, recipient confirmation (tracking mode) | `evaluateEligibility`, `request`, `approve`, `execute`, `confirm`, `markFailed` |
| **Reconciliation** | reconciliation_runs, reconciliation_records | Statement import per provider, matching, mismatch workflow, adjustments via ledger (with approval) | `runForPeriod`, `resolve` |
| **Subscriptions** | subscription_plans, subscriptions, invoices, fee_schedules, fee_records, refund_requests* | Plans, subscribe/renew/cancel/expire, invoicing, fee calculation (only from ACTIVE legally-approved schedules), entitlement checks | `subscribe`, `renew`, `cancel`, `entitlements(userId)`, `quoteFee` |
| **Notifications** | notifications, notification_templates | Template rendering (am/en, ICU), dedupe, preference/quiet-hours enforcement, FCM + SMS adapters, delivery receipts | `enqueue(userId, templateKey, vars, dedupeKey)` |
| **Disputes** | disputes, dispute_evidence, dispute_notes, dispute_events | Submission, categories, evidence, assignment, SLA, escalation, resolution, payout blocking flag, refund linkage | `open`, `assign`, `addNote`, `escalate`, `resolve` |
| **Organizer** | — (facade) | Organizer-scoped views: dashboard aggregates, outstanding obligations, reports, announcements | composes Ekub/Rounds/Contributions/Reports |
| **Admin** | — (facade) | Staff-only controllers for user/group/transaction/payout/KYC/dispute/fee/config/risk/audit operations | composes owning modules; never bypasses them |
| **Reports** | report jobs (files) | Read-replica queries, CSV/PDF exports, scheduled operational reports | `generate(reportType, params)` |
| **Audit** | audit_logs | Hash-chained append; query API for staff | `record(event)`, `search` |
| **Risk** | risk_events | Rule-based signals (velocity, new device before payout, duplicate ID/account, recon mismatch), blocking holds | `evaluate(context)`, `raise`, `isBlocked(subject)` |

\* `refund_requests` owned by Payments for execution; refund *decisions* live in Disputes/Admin.

## 3. Request pipeline (per HTTP call)

```
Request
 → RequestIdMiddleware (X-Request-Id, traceparent)
 → Helmet / CORS (allow-list) / body size limits
 → RateLimitGuard (Redis sliding window; per IP + per principal + per route class)
 → AuthGuard (JWT verify: alg pin, kid, aud, iss, exp; session not revoked via Redis denylist)
 → PermissionGuard (@RequirePermission('payout:approve'))
 → StepUpGuard (@RequireStepUp(maxAgeSec)) for sensitive permissions
 → ValidationPipe (whitelist, forbidNonWhitelisted, transform)
 → IdempotencyInterceptor (@Idempotent) for money-moving POSTs
 → Controller → Application service
      → PolicyService.assert(principal, action, resource)   # resource-level (ownership, group role)
      → TransactionManager.run(...)                          # domain changes + outbox + audit
 → ResponseSerializer (DTO whitelist; strips internal fields)
 → ProblemDetailsExceptionFilter (RFC 9457, stable codes, no stack traces)
 → AccessLogInterceptor (pino; redacted)
```

Authorization is enforced twice by design: route-level permission (coarse) **and** resource-level
policy inside the service (fine: "is this user an organizer *of this group*?"). The service-level
check is the one that matters; it also runs when the same service is called from a job.

## 4. Domain events (published via outbox)

| Event | Producer | Consumers |
|---|---|---|
| `user.registered`, `user.suspended`, `user.phone_changed` | Users/Auth | Notifications, Risk |
| `kyc.submitted`, `kyc.approved`, `kyc.rejected` | Identity | Notifications, Users (level) |
| `group.submitted_for_review`, `group.activated`, `group.completed`, `group.cancelled` | Ekub/Rounds | Notifications, Discovery (view refresh), Reports |
| `membership.applied`, `.approved`, `.rejected`, `.confirmed`, `.removed` | Membership | Notifications, Discovery |
| `invitation.created`, `.accepted` | Invitation | Notifications |
| `round.opened`, `.collection_complete`, `.overdue`, `.completed` | Rounds | Notifications, Payouts (eligibility) |
| `obligation.due`, `.overdue`, `.defaulted`, `.settled` | Contributions | Rounds, Notifications, Risk |
| `payment.succeeded`, `.failed`, `.needs_review` | Payments | Contributions, Subscriptions, Notifications, Risk |
| `disbursement.confirmed`, `.failed` | Payments | Payouts, Notifications |
| `payout.requested`, `.approved`, `.executed`, `.confirmed`, `.failed` | Payouts | Notifications, Rounds, Audit |
| `dispute.opened`, `.blocking_set`, `.resolved` | Disputes | Payouts, Notifications |
| `recon.mismatch_found` | Reconciliation | Risk, Notifications (staff) |

Event consumers are idempotent: each handler records `(eventId, handlerName)` in Redis with TTL and
relies on domain-level idempotency (unique keys) as the durable guarantee.

## 5. Error model

```json
{
  "type": "https://docs.digitalekub.et/errors/obligation-already-settled",
  "title": "Contribution already settled",
  "status": 409,
  "code": "OBLIGATION_ALREADY_SETTLED",
  "detail": "This contribution was settled on 2026-12-01.",
  "instance": "/api/v1/contributions/0193…/pay",
  "requestId": "req_01JF…",
  "errors": [{ "field": "amount", "code": "INVALID_FORMAT" }]
}
```

* `code` values are stable and listed in `packages/api-contracts/error-codes.json`; clients map them to
  localised messages. `detail` is localised by `Accept-Language` (`am`, `en`).
* For resources the caller may not know exist (private groups), the API returns **404**, never 403.
* 5xx responses never include internal messages; the `requestId` links to logs.

## 6. Background worker composition

`worker.ts` boots the same `AppModule` with `HttpModule` disabled and registers BullMQ processors per
queue. Queue-to-module ownership and schedules are defined in
[12 — Background jobs](12-background-jobs.md).

## 7. Configuration and feature flags

| Flag / config | Default | Effect |
|---|---|---|
| `CUSTODY_ENABLED` | `false` | Allows PROVIDER_COLLECTED/PARTNER_HELD groups. Boot fails in production if true without `custody_authorisation_ref` |
| `COMPANY_ACCOUNT_EKUBS_ENABLED` | `false` until D-01/D-03 resolved | Allows Ekubs whose members transfer to the company's own account outside the app, confirmed by Finance, with custody off. The company still holds members' money (booked in the CUSTODY ledger) |
| `PUBLIC_EKUB_ENABLED` | `false` in production until D-03 resolved | Enables public group creation and discovery |
| `PAYMENT_PROVIDERS_ENABLED` | `[]` | Allow-list of provider codes |
| `SANDBOX_PROVIDER_ENABLED` | `true` dev/staging, **must be false** in production (boot check) | |
| `FEES_ENABLED` | `false` | Fee assessment requires ACTIVE fee schedule with legal reference |
| `payout.dualApprovalThreshold` | e.g. 100,000.00 ETB (config) | Above it, `requiredApprovals = 2` |
| `payoutAccount.cooldownHours` | 72 | New/changed payout account cannot receive payouts |
| `security.newDevicePayoutHoldHours` | 48 | After new-device login or phone change |
