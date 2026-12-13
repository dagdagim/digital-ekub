# ADR 0003 — Phase 4 financial engine choices

* **Status:** accepted (Phase 4, 2026-12-13)
* **Owners:** backend leads, finance operations

## Context

Phase 4 adds money movement: the double-entry ledger, contributions (tracking and custodial),
the payment provider port and sandbox, payouts with maker-checker, reconciliation, refunds,
fee schedules, subscriptions and invoices (docs/07, docs/08, docs/09, docs/16). The documents
left some points open, or needed a firmer rule once written as code. This ADR records the
choices.

## Decisions

### Payments

1. **Success needs our own server-side query.** A webhook only triggers a provider status
   query. A payment becomes `SUCCEEDED` only when that query matches the amount, currency and
   reference. A client claim or a webhook claim is never enough.
2. **Duplicate webhooks increment `attempts` on the original row.** No `DUPLICATE` row is
   written.
3. **Forged webhooks are stored under a namespaced hash** (`sha256('unverified:' + hash)`)
   with status `SIGNATURE_INVALID`, so a forgery cannot claim the hash of a real delivery
   later. Each forgery records a `WEBHOOK_FORGERY` risk event and returns 401.
4. **`uq_payment_active_per_obligation` excludes `NEEDS_REVIEW`.** A late success on a payment
   that has already been replaced must still be recordable; its money goes to suspense. The
   obligation status is what guards against new payments.
5. **Unknown outcomes are never resent.** Something that fails before sending leaves the
   payment `CREATED`, and it is re-sent with the same reference (the provider's idempotency
   key). A timeout or an unexpected error after the call started is `INITIATION_UNCONFIRMED`
   and is resolved only by querying.
6. **Disbursements fall back to the sandbox outside production.** An account at a provider
   with no integrated adapter is paid through `SANDBOX`. Production refuses to boot with the
   sandbox registered (SEC-08).

### Contributions

7. **Tracking attestation order:** the collector (the round recipient, or the organizer when
   the organizer collects) if they are not the payer; otherwise the organizer; otherwise any
   other active member. The organizer may break a tie after `ATTESTATION_ESCALATION_DAYS`, but
   never on their own payment. Collector-initiated recording is deferred.
8. **Obligation `SETTLED → OVERDUE` is allowed,** but only from provider evidence (a
   chargeback). The ledger pause rule still applies if the pool cannot cover the reversal.
9. **Receipts are JSON only** (Ethiopian and Gregorian dates, masked references). A receipt
   is verified with a token: the receipt id plus an HMAC of it (`/receipts/verify/:token`).
   PDF rendering waits for Phase 5 notifications.

### Payouts

10. **The organizer requests; there is no system-initiated request.** Approve and reject live
    only under `/admin/payouts/:id/*`. Customers can cancel only before the first approval.
11. **The payout amount is the sum of the round's CONFIRMED contributions,** late fees
    included. The server computes it at request time and checks it again at approval and at
    execution (`AMOUNT_CHANGED`).
12. **`PAYOUT_STATE_INVALID` replaces `ALREADY_DECIDED`.** A second decision on a decided
    request returns `PAYOUT_STATE_INVALID`.
13. **A reversal fails the request and reopens the round.** A provider reversal of a
    confirmed payout reverses the settle journal, releases the reservation back to the pool,
    sets the request to `FAILED` and moves the round from `COMPLETED` back to
    `PAYOUT_PENDING`, so a new request can be made. Round `COMPLETED → PAYOUT_PENDING` is
    allowed only for this.
14. **Tracking payouts need two parties.** The organizer's declaration (method and time) is
    stored in the eligibility snapshot, and the recipient confirms or denies receipt with a
    step-up (`payout:confirm_receipt`, a new permission). A denial or a wrong amount opens a
    `Dispute` (`DSP-` reference) and sets the attempt to `NEEDS_REVIEW`.
15. **Retry is a new request.** It is allowed only after a provider-confirmed failure. The
    operator becomes the maker, and the new request needs a fresh approval.

### Back office

16. **Generic approvals execute the stored payload verbatim.** The payload is hashed when
    requested, the hash is checked again at decision time (a tampered payload is
    `APPROVAL_PAYLOAD_INVALID`), and the change is executed in the deciding transaction. The
    approver needs `approvals:decide` (new) plus the permission of the request's type.
17. **Payment resolution:**
    * `FAIL` needs the provider to confirm the failure, and no suspense may be held for the
      payment.
    * `APPLY_SUSPENSE` is a `LEDGER_ADJUSTMENT` approval. Once approved, it moves the
      suspense money into the pool, records a PROVIDER_VERIFIED contribution of the amount
      actually received, and settles the obligation.
    * `REFUND_SUSPENSE` opens a refund request and frees the obligation so it can be paid
      again. The original payment stays `NEEDS_REVIEW`, and the refund record is its
      resolution.
18. **Refunds are maker-checker on the refund request itself.** They do not use a generic
    approval. The money is reserved from the pool, or from suspense for `SUSPENSE_REFUND`.
    When the provider confirms, it settles to clearing. A failure or reversal unwinds the
    reservation with ledger reversals. In this phase, refunds change no obligation or
    contribution state; dispute-driven effects come in Phase 5.
19. **Reconciliation blocks payouts through risk events.** Each unmatched statement line or
    internal success becomes an `UNRESOLVED` record plus a `RECONCILIATION_MISMATCH` risk
    event, which is blocking when the payment touches a group pool. Payout eligibility
    already refuses blocking risk events (PAY-07). Runs are idempotent for each provider and
    period. The daily job runs at 02:00 Addis Ababa time for the previous day.
20. **Fee schedules are records only.** Drafts are versioned. Activation needs a
    `legalApprovalRef` (DB CHECK) and a `FEE_SCHEDULE_ACTIVATION` approval, and it retires
    the previous version. No code path assesses fees yet (`feeAssessmentEnabled: false`).
21. **Subscriptions:**
    * `SubscriptionStatus` gains `PENDING`, the state of a checkout whose invoice is open.
    * Invoice numbers come from `invoice_number_seq` (`INV-<year>-<n>`). Gaps are allowed.
    * VAT is `SUBSCRIPTION_VAT_BPS`, 0 until D-11 is decided.
    * There is no automatic renewal (no stored wallet credentials). An ended period expires,
      or is cancelled when `cancelAtPeriodEnd` is set.

### Not delivered here

* **No real provider adapter:** there is no signed contract or credentials yet.
* **No 14-day staging integrity run:** it needs a deployed staging environment.

## Consequences

* Every money movement a person decides needs two different people (maker-checker on
  payouts, refunds, adjustments and fee activation). The DB triggers enforce this as well as
  the code.
* Payouts can be held by risk events from integrity, reconciliation, disputes and device
  security alike. Clearing a hold is an explicit, audited staff action.
