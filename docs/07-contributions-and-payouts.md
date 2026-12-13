# 07 — Contributions and Payouts

Companion to [06 Lifecycle](06-ekub-lifecycle.md), [08 Ledger](08-financial-ledger.md) and
[09 Payments](09-payment-integration.md).

## 1. Principles

1. The client never states an amount or a success. The server computes what is owed and decides what
   happened, from evidence.
2. Evidence classes are explicit (`PROVIDER_VERIFIED`, `PARTNER_VERIFIED`, `MUTUAL_ATTESTATION`) and
   shown on receipts and reports. Nobody can confuse "both people say it was paid" with "the provider
   confirmed it".
3. Approval ≠ execution ≠ confirmation. Each is a separate state, actor, and record.
4. Every money state change and its ledger journal happen in one database transaction.

## 2. Contribution flows

### 2.1 Custodial (`PROVIDER_COLLECTED`) — verified provider payment

```mermaid
sequenceDiagram
  participant M as Member app
  participant API as api
  participant DB as PostgreSQL
  participant P as Provider
  participant W as worker

  M->>API: POST /contributions/:id/pay {providerCode} + Idempotency-Key
  API->>DB: lock obligation (DUE/OVERDUE) → PROCESSING; insert payment(CREATED, amount from server)
  API->>P: initiateCollection(reference, totalAmount, payer MSISDN)
  P-->>API: providerReference / checkout URL / USSD push sent
  API->>DB: payment → PENDING_PROVIDER (+event)
  API-->>M: 202 {paymentId, nextAction}
  Note over M,P: Member approves in Telebirr/M-PESA/bank app (PIN entered at provider, never in our app)
  P->>API: webhook (signed)
  API->>DB: insert payment_webhooks (unique) → 200
  API->>W: enqueue process-webhook (jobId = paymentId)
  W->>P: queryStatus(reference)  (authoritative confirmation)
  alt provider says SUCCESS and amount/currency/reference match
    W->>DB: BEGIN
    W->>DB: payment → SUCCEEDED (verifiedAt)
    W->>DB: contribution CONFIRMED (PROVIDER_VERIFIED) — partial unique guards double settle
    W->>DB: obligation → SETTLED (isLate computed)
    W->>DB: ledger: Dr Provider clearing / Cr Group pool (+ fee lines if any)
    W->>DB: outbox: payment.succeeded, obligation.settled
    W->>DB: COMMIT
    W-->>M: push "Payment confirmed" + receipt
  else amount mismatch
    W->>DB: payment → NEEDS_REVIEW; ledger: Dr Provider clearing / Cr Suspense; RiskEvent
  else provider says FAILED/EXPIRED
    W->>DB: payment → FAILED; obligation → DUE/OVERDUE
  end
```

If no webhook arrives, the `payments.poll-pending` job queries status with backoff
(1, 2, 5, 10, 30 min, then hourly to 24 h); at expiry with no provider confirmation the payment becomes
`EXPIRED` but is **still included in reconciliation**, which can later find it was actually paid (then
it is resolved through the late-success path below).

**Late success after FAILED/EXPIRED** (provider eventually reports success): the payment moves to
`NEEDS_REVIEW`, never silently to `SUCCEEDED`. Funds are posted to `Suspense` (they are real money the
platform holds). An operator then either applies them to the obligation (if still unsettled) or
refunds them (if the member had meanwhile paid again).

### 2.2 Tracking mode — mutual attestation

```mermaid
sequenceDiagram
  participant Payer
  participant API
  participant Rcv as Recipient / Organizer (collector)
  Payer->>API: POST /contributions/:id/off-platform {method, paidAt, reference?, evidence?}
  API->>API: contribution PENDING_ATTESTATION; obligation PROCESSING; attestation(PAYER, CONFIRM)
  API-->>Rcv: push/SMS "Confirm you received 1,000.00 ETB from Abebe"
  alt CONFIRM
    Rcv->>API: POST /contribution-records/:id/attest {CONFIRM}
    API->>API: contribution CONFIRMED (MUTUAL_ATTESTATION); obligation SETTLED; TRACKING-book journal
  else DENY
    Rcv->>API: attest {DENY}
    API->>API: contribution REJECTED; obligation back to DUE/OVERDUE; prompt dispute
  else no answer in 7 days
    API->>API: escalate to organizer (if organizer ≠ payer and ≠ collector) → organizer may attest
  end
```

The collector can also initiate ("I received cash from Abebe") — then the payer must confirm. Either
way two independent parties sign. The organizer cannot attest their own contribution.

## 3. Duplicate and inconsistent payment protection

| Threat | Control |
|---|---|
| Double tap / network retry on "Pay" | `Idempotency-Key` replay returns the same `paymentId` |
| Two devices pay the same obligation | Partial unique index: one active collection per obligation → `409 PAYMENT_ALREADY_IN_PROGRESS` returning the existing payment |
| Same webhook delivered twice | Unique `(provider, eventId)` / `(provider, payloadHash)` at insert; processing job id = payment id |
| Out-of-order webhooks (FAILED after SUCCEEDED) | Status precedence: terminal states never regress; contradicting terminal evidence ⇒ `NEEDS_REVIEW` + risk event |
| Member pays twice through provider app outside our flow | Second credit arrives with unknown/duplicate reference ⇒ Suspense + reconciliation ⇒ refund |
| Incorrect amount | Amount mismatch ⇒ Suspense, `NEEDS_REVIEW`; obligation stays unsettled |
| Forged webhook | Signature verification + mandatory server-side status query before success |
| Client claims success (`?status=success` redirect) | Ignored: redirect pages only trigger `refresh-status`, which queries the provider |

## 4. Payout flows

### 4.1 Eligibility (evaluated at request, at approval, and immediately before execution)

| Check | Source of truth |
|---|---|
| Round collection complete, or shortfall policy satisfied with recipient consent | obligations |
| Scheduled payout time reached | round |
| Recipient membership `ACTIVE`, not `SUSPENDED`, position not already paid | membership, payout_positions |
| Recipient KYC ≥ configured level for payout amount (e.g. L2 above 20,000.00 ETB) | users |
| Payout account active, out of cooldown, name matches (custodial) | payout_accounts |
| No new-device / phone-change hold active | sessions, risk |
| No blocking dispute on group/round/recipient | disputes |
| No blocking risk event on recipient or group | risk_events |
| Group-pool ledger balance ≥ payout amount (custodial) | ledger balances |
| Group and round not suspended | group, round |

The full snapshot (inputs + results) is stored on the payout request for audit.

### 4.2 Custodial payout (maker-checker + verified confirmation)

```mermaid
sequenceDiagram
  participant S as Scheduler / Organizer (maker)
  participant F as Finance approver (checker)
  participant API
  participant W as worker
  participant P as Provider
  S->>API: POST /payouts {roundId}
  API->>API: eligibility → request PENDING_APPROVAL (requiredApprovals 1 or 2)
  F->>API: POST /payouts/:id/approve (TOTP step-up)
  API->>API: trigger: approver ≠ requester ≠ recipient; re-check eligibility → APPROVED
  API->>W: enqueue payouts.execute (jobId = requestId)
  W->>W: BEGIN; lock request; create payout attempt QUEUED;
  W->>W: ledger RESERVE: Dr Group pool / Cr Payouts in transit; COMMIT
  W->>P: initiateDisbursement(reference, amount, recipient account)
  P-->>W: accepted (providerReference) → payout SUBMITTED; round PAYOUT_IN_PROGRESS
  P->>API: webhook → stored → job
  W->>P: queryDisbursementStatus
  alt confirmed
    W->>W: BEGIN; payout CONFIRMED; ledger SETTLE: Dr Payouts in transit / Cr Provider clearing; round COMPLETED; COMMIT
  else definitively failed (provider confirms not paid)
    W->>W: BEGIN; payout FAILED; ledger RELEASE: Dr Payouts in transit / Cr Group pool; request FAILED; round PAYOUT_PENDING; COMMIT
  else unknown / timeout
    W->>W: payout stays SUBMITTED → polling → after SLA NEEDS_REVIEW (never auto-retried)
  end
```

Rules:

* **Never retry a disbursement whose outcome is unknown.** A timeout is not a failure. Retrying could
  pay twice. Only a provider-confirmed failure releases the reservation; a new attempt then requires a
  new approval (`POST /admin/payouts/:id/retry`).
* Partial unique index guarantees one live attempt per request; the ledger reservation guarantees the
  pool cannot fund two payouts.
* `CONFIRMED` is set only from verified provider status, never from an admin button.

### 4.3 Tracking payout

* `contributionCollector = ORGANIZER`: organizer requests payout (declares the pot handed over,
  method, time) → payout `AWAITING_RECIPIENT_CONFIRMATION` → recipient `confirm-receipt` (step-up) →
  `CONFIRMED`, TRACKING-book journal, round `COMPLETED`. Recipient denial ⇒ automatic dispute,
  round stays `PAYOUT_IN_PROGRESS`, organizer flagged.
* `contributionCollector = RECIPIENT_DIRECT`: no payout object; each attested contribution is the
  transfer. Round completes when all obligations are settled.

### 4.4 Reversal and recovery (custodial)

| Scenario | Workflow |
|---|---|
| Provider reverses a confirmed disbursement (e.g. wrong account closed) | Provider evidence → payout `REVERSED`, ledger reversal of SETTLE (funds back in clearing → pool via RELEASE-equivalent journal), round back to `PAYOUT_PENDING`, recipient notified to fix account |
| Payout sent to wrong recipient due to our error | Incident; legal recovery process (D-20). Ledger: receivable from recipient via adjustment approval; group made whole from platform funds only if company policy decides (never automatic) |
| Contribution charged back / reversed by provider | Contribution `REVERSED`, obligation back to `OVERDUE`, reversal journal; if round already paid out, pool goes into deficit → `RiskEvent(CRITICAL)` + ops runbook |

## 5. Refunds (custodial)

Triggered by: dispute resolution, duplicate payment, overpayment in suspense, group cancellation
before payout, terminated group wind-down.

States: `REQUESTED → UNDER_REVIEW → APPROVED (maker-checker) → PROCESSING → COMPLETED | FAILED`.
Ledger: reserve (Dr Group pool or Suspense / Cr Refunds in transit) → settle on provider confirmation
(Dr Refunds in transit / Cr Provider clearing), or release on confirmed failure. A refund can never
exceed the net verified amount of the original payment minus earlier refunds (checked under lock).

## 6. Receipts

Generated for every confirmed contribution, payout and invoice payment: receipt number, parties
(display names), group, round, amount, evidence class, provider reference (masked), Gregorian and
Ethiopian date/time (Addis Ababa), ledger transaction id, QR code containing a signed verification
URL (`/r/<receiptId>.<signature>`) that shows only receipt validity, not personal data.
