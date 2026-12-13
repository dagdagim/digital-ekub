# 08 — Financial Ledger Design

## 1. Goals

* Double-entry: every journal (ledger transaction) has ≥ 2 entries and Σdebits = Σcredits.
* Append-only: posted records are never updated or deleted; corrections are reversal journals.
* Idempotent: each journal has a business idempotency key; posting the same event twice is a no-op
  that returns the original journal.
* Atomic: a journal and the domain state change it records commit together or not at all.
* Exact: amounts are `bigint` santim; there is no floating-point anywhere in the money path.
* Traceable: every journal points to its source (`sourceType`, `sourceId`) and every domain record
  points to its journal.
* Separated: member money is a **liability** of the platform (funds held for groups), never revenue.

## 2. Two books

| Book | Represents | Used when |
|---|---|---|
| `CUSTODY` | Real funds in accounts the platform controls (provider collection/settlement accounts) | `PROVIDER_COLLECTED` / `PARTNER_HELD` groups; subscription revenue; fees |
| `TRACKING` | Memo record of money that moved **off-platform** between members | `TRACKING` groups |

A journal posts to exactly one book (DB-enforced). Financial statements are produced from `CUSTODY`
only. `TRACKING` exists so group statements, member standing and completion checks use the same
engine and invariants, without pretending the platform holds that money.

## 3. Chart of accounts

Account codes are structured: `BOOK:TYPE:PURPOSE[:OWNER_ID]`. Per-group and per-provider accounts are
created on demand (group activation, provider enablement).

### CUSTODY book

| Code | Type | Normal | Meaning |
|---|---|---|---|
| `CUSTODY:ASSET:PROVIDER_CLEARING:<provider>` | Asset | Debit | Funds held at a provider collection/settlement account |
| `CUSTODY:ASSET:BANK_OPERATING` | Asset | Debit | Platform operating bank account (after provider settlement sweeps) |
| `CUSTODY:LIABILITY:GROUP_POOL:<groupId>` | Liability | Credit | Money held on behalf of a group (contributions not yet paid out) |
| `CUSTODY:LIABILITY:PAYOUTS_IN_TRANSIT:<provider>` | Liability | Credit | Reserved for a submitted, unconfirmed disbursement |
| `CUSTODY:LIABILITY:REFUNDS_IN_TRANSIT:<provider>` | Liability | Credit | Reserved for a submitted, unconfirmed refund |
| `CUSTODY:LIABILITY:SUSPENSE` | Liability | Credit | Received funds not yet attributable (unknown reference, wrong amount, late success) |
| `CUSTODY:LIABILITY:TAX_PAYABLE` | Liability | Credit | VAT/other taxes on platform revenue (D-11) |
| `CUSTODY:REVENUE:SUBSCRIPTIONS` | Revenue | Credit | Organizer subscription income |
| `CUSTODY:REVENUE:SERVICE_FEES` | Revenue | Credit | Legally approved transaction service fees (disabled by default) |
| `CUSTODY:EXPENSE:PROVIDER_FEES` | Expense | Debit | Fees charged by providers to the platform |
| `CUSTODY:EXPENSE:LOSSES` | Expense | Debit | Write-offs approved by finance (e.g. unrecoverable error) |
| `CUSTODY:EQUITY:PLATFORM_CAPITAL` | Equity | Credit | Capital injected to cover losses / float |

### TRACKING book

| Code | Type | Normal | Meaning |
|---|---|---|---|
| `TRACKING:ASSET:MEMBER_PAID_OFFPLATFORM:<groupId>` | Asset (memo) | Debit | Value members reported/attested as paid off-platform |
| `TRACKING:LIABILITY:GROUP_POOL:<groupId>` | Liability (memo) | Credit | Value accumulated toward the round's pot |
| `TRACKING:ASSET:ARREARS_RECEIVABLE:<membershipId>` | Asset (memo) | Debit | Amounts covered by organizer guarantee, owed by defaulter |

The `allowNegative=false` flag is set on all pool, in-transit and suspense accounts; the
non-negative trigger turns an over-reservation into a failed transaction rather than a silent deficit.

## 4. Posting rules (journal templates)

Each domain event maps to exactly one template. Templates are code (`ledger/domain/templates.ts`),
reviewed by finance, unit-tested for balance, and identified by `LedgerTransactionType`.

Notation: `Dr account amount` / `Cr account amount`. `C` = contribution amount, `F` = customer fee,
`PF` = provider fee, `X` = payout amount.

| # | Event | Type | Entries | Idempotency key |
|---|---|---|---|---|
| 1 | Verified contribution collection | `CONTRIBUTION_RECEIVED` | Dr `PROVIDER_CLEARING:p` C+F · Cr `GROUP_POOL:g` C · Cr `SERVICE_FEES` F (only if F>0 and fee schedule active) | `contribution:<paymentId>` |
| 2 | Late fee collected (to group) | `LATE_FEE_RECEIVED` | Dr `PROVIDER_CLEARING:p` · Cr `GROUP_POOL:g` | `latefee:<paymentId>` |
| 3 | Payout reserved at execution | `PAYOUT_RESERVED` | Dr `GROUP_POOL:g` X · Cr `PAYOUTS_IN_TRANSIT:p` X | `payout-reserve:<payoutId>` |
| 4 | Payout confirmed by provider | `PAYOUT_SETTLED` | Dr `PAYOUTS_IN_TRANSIT:p` X · Cr `PROVIDER_CLEARING:p` X | `payout-settle:<payoutId>` |
| 5 | Payout confirmed failed | `PAYOUT_RELEASED` | Dr `PAYOUTS_IN_TRANSIT:p` X · Cr `GROUP_POOL:g` X | `payout-release:<payoutId>` |
| 6 | Provider fee (from statement) | `PROVIDER_FEE` | Dr `PROVIDER_FEES` PF · Cr `PROVIDER_CLEARING:p` PF | `provider-fee:<reconRecordId>` |
| 7 | Unattributable receipt | `SUSPENSE_RECEIPT` | Dr `PROVIDER_CLEARING:p` · Cr `SUSPENSE` | `suspense:<paymentId or providerRef>` |
| 8 | Suspense applied to obligation | `SUSPENSE_RESOLUTION` | Dr `SUSPENSE` · Cr `GROUP_POOL:g` | `suspense-apply:<approvalId>` |
| 9 | Refund reserved / settled / released | `REFUND_RESERVED` / `REFUND_SETTLED` / (`REVERSAL`) | Dr `GROUP_POOL:g` or `SUSPENSE` · Cr `REFUNDS_IN_TRANSIT:p` → Dr `REFUNDS_IN_TRANSIT:p` · Cr `PROVIDER_CLEARING:p` | `refund-*:<refundId>` |
| 10 | Subscription paid | `SUBSCRIPTION_PAYMENT` | Dr `PROVIDER_CLEARING:p` total · Cr `SUBSCRIPTIONS` net · Cr `TAX_PAYABLE` tax | `subscription:<paymentId>` |
| 11 | Off-platform contribution attested | `OFFPLATFORM_CONTRIBUTION` | Dr `TRACKING:MEMBER_PAID_OFFPLATFORM:g` C · Cr `TRACKING:GROUP_POOL:g` C | `offplatform:<contributionId>` |
| 12 | Off-platform payout confirmed | `OFFPLATFORM_PAYOUT` | Dr `TRACKING:GROUP_POOL:g` X · Cr `TRACKING:MEMBER_PAID_OFFPLATFORM:g` X | `offplatform-payout:<payoutId or roundId>` |
| 13 | Reconciliation adjustment (approved) | `RECONCILIATION_ADJUSTMENT` | Case-specific, always balanced, requires `ApprovalRequest(LEDGER_ADJUSTMENT)` | `recon-adjust:<approvalId>` |
| 14 | Reversal of any journal | `REVERSAL` | Mirror of the original (debits↔credits), `reversesTransactionId` set | `reversal:<originalTxnId>` |

Important consequences:

* After a round is fully paid out, `GROUP_POOL:g` returns to exactly zero (plus any late fees, which
  are distributed per rules). Group completion asserts this.
* `Σ PROVIDER_CLEARING:p` must equal the provider's reported settlement balance minus sweeps; this is
  the core reconciliation check.
* Member money (`GROUP_POOL`) never touches a revenue account. Fees are separate lines with their own
  fee record and disclosure.

## 5. Posting API (only entry point)

```ts
interface JournalLine { accountCode: string; direction: 'DEBIT' | 'CREDIT'; amount: Money }

interface PostJournalCommand {
  book: 'CUSTODY' | 'TRACKING';
  type: LedgerTransactionType;
  idempotencyKey: string;
  effectiveDate: LocalDate;           // Addis Ababa accounting date
  source: { type: string; id: string };
  groupId?: string;
  description: string;
  lines: JournalLine[];
  postedBy: { type: ActorType; id?: string };
}

// Must be called inside the caller's DB transaction (tx passed explicitly).
LedgerService.post(tx, cmd): Promise<LedgerTransaction>   // returns existing txn on idempotent replay
LedgerService.reverse(tx, originalTxnId, reason, actor): Promise<LedgerTransaction>
LedgerService.balance(accountCode, { asOf? }): Promise<Money>
LedgerService.trialBalance(book, { asOf }): Promise<TrialBalance>
```

`post` algorithm:

1. Validate in memory: ≥ 2 lines, all amounts > 0, single currency `ETB`, Σdebits = Σcredits, all
   accounts exist, active, same book. (Fail fast with a domain error; DB triggers are the backstop.)
2. `INSERT … ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`. If nothing returned, load the
   existing journal; if its lines differ from the command ⇒ throw `IdempotencyConflict` (a bug or an
   attack — alert).
3. Lock `ledger_account_balances` rows for the involved accounts in ascending account-id order
   (`SELECT … FOR UPDATE`) — deterministic order prevents deadlocks.
4. Insert entries; update balance projections (`balance += signed amount` relative to normal side).
5. Non-negative trigger and deferred balance trigger validate at commit.

## 6. Reversals and corrections

* Posted journals are immutable (trigger + revoked `UPDATE/DELETE` for the runtime DB role).
* A reversal is a new journal with mirrored lines and `reversesTransactionId` (unique — a journal is
  reversed at most once). A correction is reversal + new correct journal, both linked to the same
  `ApprovalRequest`.
* Reversals of `CUSTODY` journals require maker-checker unless produced by an automated, provider-
  evidenced flow (payout release, chargeback).

## 7. Balances

* `ledger_account_balances` is a projection updated in the posting transaction for O(1) reads
  (eligibility checks, dashboards).
* Nightly `ledger.integrity` job recomputes every account balance from `ledger_entries` and compares;
  any difference ⇒ `RiskEvent(CRITICAL, LEDGER_PROJECTION_DRIFT)`, page on-call, payouts auto-paused
  (`system_config.payouts.paused = true`).
* Historical balances (`asOf`) are computed from entries (indexed by `(accountId, createdAt)`).

## 8. Invariants checked continuously

| Invariant | Where checked |
|---|---|
| Each journal balanced, ≥ 2 lines, single book | DB deferred trigger; posting service; property tests |
| Entries immutable | DB trigger + privileges; test attempts UPDATE/DELETE |
| Σ all debits = Σ all credits per book (trial balance) | Nightly job; admin endpoint |
| Projection = recomputed balance per account | Nightly job |
| Pool accounts never negative | Trigger |
| Every `CONFIRMED` contribution has exactly one journal; every `SETTLED` custodial obligation has a `PROVIDER_VERIFIED` contribution | Nightly consistency job |
| Every `CONFIRMED` payout has reserve + settle journals; every `FAILED` has reserve + release | Nightly consistency job |
| `GROUP_POOL` = Σ settled contributions − Σ confirmed/reserved payouts − refunds for each group | Nightly + on group completion |
| `PROVIDER_CLEARING` matches provider statements | Reconciliation job |

## 9. Reconciliation

Daily per provider (and on demand):

1. Import the provider statement/transaction report (API or uploaded file stored as `FileObject`).
2. Match on `providerReference`, then on our `reference`, then on (amount, MSISDN, time window) as
   a suggestion only.
3. Classify each line: `MATCHED`, `AMOUNT_MISMATCH`, `STATUS_MISMATCH`, `MISSING_INTERNAL` (provider
   has it, we do not), `MISSING_AT_PROVIDER` (we think succeeded, provider does not), `DUPLICATE`.
4. `MATCHED` lines post provider-fee journals where the statement shows fees.
5. Everything else creates `reconciliation_records` (UNRESOLVED) and a risk event; payouts for
   affected groups are blocked until resolved if the mismatch touches their pool.
6. Resolutions that move money use `ApprovalRequest(LEDGER_ADJUSTMENT)` → templates 8/13/14.

Settlement sweeps (provider → bank) are recorded when bank statements are imported
(`Dr BANK_OPERATING / Cr PROVIDER_CLEARING`) — Phase 4 scope, after the safeguarding model is known.

## 10. Worked example (custodial, 3 members × 1,000.00 ETB, no fees)

| Step | Journal | GROUP_POOL | CLEARING | IN_TRANSIT |
|---|---|---|---|---|
| Abebe pays (verified) | Dr CLEARING 100000 / Cr POOL 100000 | 1,000.00 | 1,000.00 | 0 |
| Sara pays | same | 2,000.00 | 2,000.00 | 0 |
| Kebede pays | same | 3,000.00 | 3,000.00 | 0 |
| Payout to Abebe reserved | Dr POOL 300000 / Cr IN_TRANSIT 300000 | 0 | 3,000.00 | 3,000.00 |
| Provider confirms | Dr IN_TRANSIT 300000 / Cr CLEARING 300000 | 0 | 0 | 0 |

All balances return to zero at round end; trial balance holds at each step.

## 11. Money handling in code

* `Money` value object: `{ santim: bigint; currency: 'ETB' }`, operations `add`, `subtract`,
  `multiply(int)`, `allocate(ratios)` (largest-remainder, for pro-rata splits so the parts always sum
  to the whole), `percentBps(bps, rounding)` with explicit rounding mode (`HALF_EVEN` default for fees,
  documented per fee schedule).
* Parsing from API: strict regex, no `parseFloat`; `"1500.00"` → `150000n`.
* Serialising: `bigint` → `"1500.00"`. Prisma `BigInt` maps directly.
* Lint rule bans `Number(…)`/`parseFloat` on fields typed `Money`, and arithmetic operators on
  `bigint` outside the `Money` class.
