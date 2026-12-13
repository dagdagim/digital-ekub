# 06 — Ekub Business Lifecycle

This is the core domain. Every state below is a column value with an explicit transition table in
code (`domain/*.state-machine.ts`); every transition writes an event/audit row. Any transition not
listed is illegal and throws.

## 1. The fifteen lifecycle steps mapped to the system

| # | Step (brief) | System action | Resulting state |
|---|---|---|---|
| 1 | Group creation | `POST /ekubs` → group + rules v1 (DRAFT) + organizer membership | Group `DRAFT` |
| 2 | Group configuration | `PATCH /ekubs/:id`, invitations prepared, positions planned | `DRAFT` |
| 3 | Member registration | `POST /ekubs/:id/submit` → private: `RECRUITING`; public: `PENDING_REVIEW` → staff verify → `RECRUITING`. Invitations accepted / applications approved | Memberships `PENDING_CONFIRMATION` |
| 4 | Membership confirmation | Each member accepts agreement hash (`/members/me/confirm`); positions assigned and acknowledged | Memberships `CONFIRMED`; group `READY` when full and all confirmed |
| 5 | Group activation | `POST /ekubs/:id/activate` (SERIALIZABLE): rules ACTIVE + frozen, positions locked, ledger accounts created | Group `ACTIVE`, memberships `ACTIVE` |
| 6 | Round generation | Same transaction: N rounds with deadlines + N×M obligations | Rounds `SCHEDULED`, obligations `SCHEDULED` |
| 7 | Contribution collection | Scheduler opens round at `startsAt`; obligations `DUE`; reminders | Round `COLLECTING` |
| 8 | Contribution verification | Custodial: provider-verified payment → settlement. Tracking: payer record + counterparty attestation | Obligations `SETTLED` |
| 9 | Payout eligibility validation | On last settlement or deadline/grace evaluation: eligibility checks | Round `COLLECTION_COMPLETE` or `OVERDUE` → `PAYOUT_PENDING` |
| 10 | Payout approval | Maker (organizer/system) request → checker approval (custodial) | Payout request `APPROVED` |
| 11 | Payout execution | Ledger reservation + provider disbursement (custodial) / organizer hand-over (tracking) | Round `PAYOUT_IN_PROGRESS`, payout `SUBMITTED` |
| 12 | Payout confirmation | Provider-verified disbursement, or recipient confirm-receipt | Payout `CONFIRMED` |
| 13 | Round completion | Ledger settlement, receipts, notifications | Round `COMPLETED` |
| 14 | Next round activation | Scheduler opens next round at its `startsAt` (independent of payout timing unless rules say otherwise) | Next round `COLLECTING` |
| 15 | Final group completion | After last round `COMPLETED`: pool balance must be exactly zero; memberships `COMPLETED` | Group `COMPLETED` → after reconciliation `CLOSED` |

## 2. Group state machine

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> RECRUITING: submit (private)
  DRAFT --> PENDING_REVIEW: submit (public)
  PENDING_REVIEW --> RECRUITING: staff verify
  PENDING_REVIEW --> DRAFT: staff request changes
  RECRUITING --> READY: full + all confirmed + positions acknowledged
  READY --> RECRUITING: member leaves / rules edited before activation
  READY --> ACTIVE: activate
  DRAFT --> CANCELLED: organizer cancel
  RECRUITING --> CANCELLED: organizer cancel / start date passed unfilled
  READY --> CANCELLED: organizer cancel
  ACTIVE --> SUSPENDED: staff (fraud, dispute, legal)
  SUSPENDED --> ACTIVE: staff resume
  ACTIVE --> COMPLETED: last round completed
  SUSPENDED --> TERMINATED: approved wind-down
  ACTIVE --> TERMINATED: approved wind-down
  COMPLETED --> CLOSED: reconciled + pool balance zero
  CANCELLED --> [*]
  TERMINATED --> [*]
  CLOSED --> [*]
```

Key guards:

* `RECRUITING → CANCELLED (auto)`: if `startDate` passes without reaching `READY`, a job notifies the
  organizer 72 h before; organizer can propose a new start date (members re-confirm) or the group is
  cancelled. Nothing financial exists yet, so cancellation is clean.
* `→ ACTIVE`: all preconditions in [05 §4 activate](05-api-specification.md#post-ekubsidactivate-).
* `→ TERMINATED`: only via `ApprovalRequest(GROUP_TERMINATION)` with a wind-down plan describing how
  each member's net position (contributed − received) is settled. Default safe plan: members who have
  not yet received a payout are owed refunds of their net contributions; members who received more
  than they contributed owe the difference — collection of that debt is outside platform control and
  is handled as a dispute (open decision D-16).

## 3. Membership state machine

```mermaid
stateDiagram-v2
  [*] --> PENDING_CONFIRMATION: invitation accepted / application approved
  PENDING_CONFIRMATION --> CONFIRMED: accepts agreement hash
  CONFIRMED --> PENDING_CONFIRMATION: rules changed before activation
  PENDING_CONFIRMATION --> EXITED: leaves before activation
  CONFIRMED --> EXITED: leaves before activation
  PENDING_CONFIRMATION --> REMOVED: organizer removes (pre-activation)
  CONFIRMED --> REMOVED: organizer removes (pre-activation)
  CONFIRMED --> ACTIVE: group activated
  ACTIVE --> SUSPENDED: defaulted / staff action
  SUSPENDED --> ACTIVE: arrears settled / staff
  ACTIVE --> REPLACED: substitution approved (D-17)
  SUSPENDED --> REMOVED: per exit policy, after default handling
  ACTIVE --> COMPLETED: group completed
  SUSPENDED --> COMPLETED: group completed with arrears recorded
```

`REPLACED` keeps the original membership and its history; the substitute gets a new membership with
`joinSource=SUBSTITUTION` that inherits the payout position (only if that position has not yet been
paid) and future obligations. How past contributions are settled between leaver and substitute is
open decision D-17; the default is **substitution disabled** after activation.

## 4. Round state machine

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED
  SCHEDULED --> COLLECTING: startsAt reached (scheduler)
  COLLECTING --> COLLECTION_COMPLETE: all obligations SETTLED/WAIVED
  COLLECTING --> OVERDUE: graceEndsAt passed with unsettled obligations
  OVERDUE --> COLLECTION_COMPLETE: arrears settled
  OVERDUE --> PAYOUT_PENDING: shortfall policy permits (pro-rata with consent / organizer guarantee)
  COLLECTION_COMPLETE --> PAYOUT_PENDING: scheduledPayoutAt reached + eligible
  PAYOUT_PENDING --> PAYOUT_IN_PROGRESS: payout approved + execution started
  PAYOUT_IN_PROGRESS --> PAYOUT_PENDING: execution failed (retry needs new approval)
  PAYOUT_IN_PROGRESS --> COMPLETED: payout CONFIRMED
  COLLECTING --> SUSPENDED: staff / blocking dispute
  OVERDUE --> SUSPENDED: staff / blocking dispute
  PAYOUT_PENDING --> SUSPENDED: staff / blocking dispute
  SUSPENDED --> COLLECTING: resume
  SUSPENDED --> PAYOUT_PENDING: resume
  SCHEDULED --> CANCELLED: group terminated
  SUSPENDED --> CANCELLED: group terminated
```

For `contributionCollector = RECIPIENT_DIRECT` (tracking), `COLLECTION_COMPLETE → COMPLETED` happens
directly: each attested contribution *is* the payout to the recipient.

## 5. Contribution obligation state machine

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED: generated at activation
  SCHEDULED --> DUE: round opened
  DUE --> PROCESSING: payment initiated / off-platform record pending attestation
  PROCESSING --> DUE: payment failed / expired / attestation denied
  PROCESSING --> SETTLED: verified evidence
  DUE --> OVERDUE: graceEndsAt passed
  OVERDUE --> PROCESSING: late payment initiated
  PROCESSING --> OVERDUE: failed after grace
  OVERDUE --> DEFAULTED: defaultAfterDays passed
  DEFAULTED --> PROCESSING: arrears payment
  DUE --> WAIVED: approved waiver
  OVERDUE --> WAIVED: approved waiver
  SCHEDULED --> CANCELLED: group terminated / member replaced before due
```

* `SETTLED` sets `isLate = settledAt > dueAt`. Late fee, if configured, is added to `lateFeeDue` at
  the moment the obligation becomes `OVERDUE` and is payable **to the group pool**, never to the
  platform (platform revenue from late fees is excluded unless legally approved — D-12).
* `WAIVED` is a **group** decision with financial consequences (the pool is short). It requires an
  `ApprovalRequest(OBLIGATION_WAIVER)` carrying unanimous consent of the remaining members (collected
  through the rule-change consent mechanism) and is therefore rare.

## 6. Schedule computation (deterministic, tested)

Inputs: `startDate (date)`, `frequency`, `deadlineOffsetDays`, `deadlineLocalTime`,
`gracePeriodHours`, `payoutOffsetDays`, `timezone = Africa/Addis_Ababa`.

```
for r in 1..numberOfRounds:
  roundStartDate   = addPeriods(startDate, frequency, r-1)        # calendar-aware (MONTHLY: same day-of-month,
                                                                  #  clamped to month end)
  startsAt         = toUtc(roundStartDate 00:00, tz)
  deadline         = toUtc(roundStartDate + deadlineOffsetDays @ deadlineLocalTime, tz)
  graceEndsAt      = deadline + gracePeriodHours
  scheduledPayout  = toUtc(date(graceEndsAt, tz) + payoutOffsetDays @ 09:00, tz)
  invariant: startsAt < deadline <= graceEndsAt < scheduledPayout <= next round startsAt + deadlineOffset
```

* Validation rejects rules where a round's payout would fall after the next round's deadline unless
  explicitly allowed (prevents overlapping rounds the members did not expect).
* Ethiopian-calendar monthly schedules (13th month Pagume of 5/6 days) are **not** enabled in v1; the
  enum exists so the decision (D-15) can be implemented without a schema change.
* Public holidays do not move deadlines in v1 (mobile money operates daily); configurable later.

## 7. Payout allocation methods

All methods fix the full order **before activation**, and every member acknowledges it as part of
confirmation. No method decides the recipient by chance at payout time.

| Method | How the order is set | Consent |
|---|---|---|
| `PREDETERMINED_ROTATION` | Deterministic rule chosen at creation: join order, or explicit list in the agreement | Implicit in agreement acceptance |
| `ORGANIZER_MANAGED` | Organizer assigns positions before activation (e.g. by members' stated needs) | Every member re-acknowledges the final order |
| `MEMBER_AGREED` | Members propose/swap positions; organizer finalises | Every member acknowledges the final order |

**Position swaps after activation** (common in practice, e.g. a member with an emergency): modelled
as a rule-change proposal limited to the two affected unpaid positions; requires both members'
consent and organizer approval, and all other members are notified (default: no veto). Paid positions
can never move.

**Random draw (እጣ / lottery)** — traditionally common, deliberately **not implemented**. There is no
enum value, no code path. Adding one requires legal review (D-04) and a new ADR.

## 8. Shortfall and default handling (the main financial risk)

When a round's deadline + grace passes with unsettled obligations:

| `shortfallPolicy` | Behaviour |
|---|---|
| `BLOCK_UNTIL_SETTLED` (default) | Round stays `OVERDUE`; payout blocked; daily reminders to defaulters; organizer alerted; after `defaultAfterDays` obligations become `DEFAULTED`, membership `SUSPENDED`, organizer must act (dispute/escalation). Next rounds continue on schedule. |
| `PAY_PRO_RATA_WITH_CONSENT` | Recipient may accept a reduced payout equal to the collected amount. Requires the **recipient's** explicit consent (step-up). Shortfall stays as receivable obligations; when arrears are later settled they are paid to the same recipient as a top-up payout. |
| `ORGANIZER_GUARANTEE` | Organizer committed in the agreement to cover defaults. Organizer pays the defaulter's obligation (recorded as a contribution *by the organizer on behalf of* with a receivable against the defaulter in the TRACKING book). Platform does not lend or guarantee. |

Risk control: a member who has **already received** their payout and then defaults is the highest
loss scenario. Mitigations (configurable, see D-19): stricter KYC for early positions in public
groups, organizer cannot take early positions in public groups, optional reputation score shown to
organizers (completed groups, late count — no hidden scoring), and legal enforceability of the signed
agreement (agreement hash + OTP-confirmed acceptance).

## 9. Rule changes after activation

```mermaid
sequenceDiagram
  participant O as Organizer
  participant API
  participant M as Members (active)
  O->>API: POST /ekubs/:id/rule-changes {changes, reason}
  API->>API: validate: only future rounds affected; paid positions untouched
  API->>API: create DRAFT rules v(n+1) + OPEN proposal (expires 7d)
  API-->>M: push + SMS "review proposed change" (diff shown)
  M->>API: POST /rule-changes/:id/consent {ACCEPT|REJECT, agreementHash}
  alt UNANIMOUS reached
    API->>API: v(n) SUPERSEDED, v(n+1) ACTIVE, regenerate SCHEDULED future rounds/obligations
    API-->>M: notify applied
  else any REJECT or expiry
    API->>API: proposal REJECTED/EXPIRED, v(n+1) REJECTED
  end
```

Already `COLLECTING` or later rounds are never regenerated. Regenerated future rounds reference the
new rules version; history keeps the old.

## 10. Cancellation, exit and removal summary (safe defaults)

| Situation | Default rule |
|---|---|
| Organizer cancels before activation | Allowed; all members/applicants notified; no money involved |
| Member exits before activation | Allowed; capacity reopens; waitlist offered first |
| Member exits after activation | Not allowed by default (`422 EXIT_NOT_PERMITTED_BY_POLICY`); dispute/support route |
| Organizer removes member after activation | Only for `DEFAULTED` members per exit policy; recorded with reason; unpaid position handling per D-17 |
| Organizer abandons group | Staff can transfer `ORGANIZER` role to a `GROUP_ADMIN` with members' consent, or terminate with wind-down |
| Group completes | Requires all rounds `COMPLETED` and group pool balance = 0 in the relevant ledger book |
