# 12 — Background Job Architecture and Notifications

## 1. Principles

* **The database decides what is due; Redis only carries work.** Schedulers are periodic "tick" jobs
  that query PostgreSQL for due items (rounds to open, obligations past grace, payments to poll).
  Nothing important depends on a delayed job surviving in Redis for weeks. If Redis is wiped, the next
  tick rebuilds all pending work.
* **Every job is idempotent** — safe to run twice, safe to run late. Job IDs are deterministic
  (`round-open:<roundId>`) so BullMQ itself deduplicates.
* **Domain events flow through the transactional outbox** (`outbox_events`) → relay → queues. A
  rolled-back transaction never emits an event; a committed one is never lost.
* Jobs call the same application services as HTTP controllers, with a `SYSTEM` principal and the same
  authorization policies.
* Every job carries trace context (`traceparent`) from the originating request/event.

## 2. Topology

```mermaid
flowchart LR
  subgraph api
    TX["Domain transaction<br/>state + ledger + outbox_events"]
    WH["Webhook intake"]
  end
  subgraph worker
    REL["outbox relay<br/>(every 1s, SKIP LOCKED)"]
    SCH["schedulers<br/>(BullMQ job schedulers)"]
    Q1[["payments"]]
    Q2[["payouts"]]
    Q3[["rounds"]]
    Q4[["notifications-critical"]]
    Q5[["notifications"]]
    Q6[["reconciliation"]]
    Q7[["ledger-integrity"]]
    Q8[["files"]]
    Q9[["reports"]]
    Q10[["maintenance"]]
    DLQ[["dead-letter (per queue)"]]
  end
  TX --> REL
  WH --> Q1
  REL --> Q1 & Q2 & Q3 & Q4 & Q5
  SCH --> Q1 & Q2 & Q3 & Q5 & Q6 & Q7 & Q10
  Q1 & Q2 & Q3 & Q4 & Q5 & Q6 & Q8 & Q9 -. exhausted retries .-> DLQ
```

The relay uses `SELECT … FROM outbox_events WHERE published_at IS NULL ORDER BY occurred_at LIMIT 500
FOR UPDATE SKIP LOCKED`, so several worker replicas relay safely in parallel.

## 3. Queue catalogue

| Queue | Jobs | Trigger | Concurrency | Retry | Idempotency key |
|---|---|---|---|---|---|
| `payments` | `process-webhook` | webhook stored | 20 | 8× exp. backoff (5 s → 30 min) | `paymentId` (serialises per payment) |
| | `poll-pending` | scheduler every 1 min | 10 | per-payment schedule (1,2,5,10,30 min, hourly ≤ 24 h) | `poll:<paymentId>:<n>` |
| | `expire-stale` | scheduler every 5 min | 1 | 3× | tick timestamp |
| `payouts` | `execute` | approval complete | 5 | **0 automatic retries** for submission; status polling only | `payoutRequestId` |
| | `poll-submitted` | scheduler every 2 min | 5 | backoff; after SLA → `NEEDS_REVIEW` | `poll:<payoutId>:<n>` |
| | `request-eligible` (custodial) | scheduler every 5 min | 2 | 3× | `roundId` |
| `rounds` | `open-due-rounds` | scheduler every 1 min | 1 | 3× | `round-open:<roundId>` |
| | `evaluate-deadlines` (DUE→OVERDUE→DEFAULTED, late fees) | scheduler every 5 min | 1 | 3× | `obl-eval:<obligationId>:<targetStatus>` |
| | `complete-groups` | event `round.completed` | 2 | 3× | `group-complete:<groupId>` |
| | `recruiting-deadline` (unfilled groups) | scheduler hourly | 1 | 3× | `group-start-check:<groupId>:<date>` |
| `notifications-critical` | OTP SMS, security alerts | direct (OTP) / outbox | 50 | 3× within 2 min, then fail (OTP is time-boxed) | `notificationId` |
| `notifications` | push/SMS/in-app fan-out, reminders | outbox, `reminder-planner` | 50 | 5× exp. backoff | `(dedupeKey, channel)` unique in DB |
| | `reminder-planner` | scheduler every 15 min | 1 | 3× | `reminder:<obligationId>:<offset>` |
| `reconciliation` | `import-statement`, `match` | scheduler daily 02:00 EAT per provider | 1 per provider | 5× | `recon:<provider>:<period>` (DB unique) |
| `ledger-integrity` | `recompute-balances`, `trial-balance`, `consistency-checks`, `audit-chain-verify` | scheduler daily 03:00 EAT | 1 | 2× | `integrity:<date>` |
| `files` | `scan-upload`, `purge-expired-objects` | upload finalize / scheduler daily | 5 | 5× | `fileId` |
| `reports` | `generate-report` | API request / schedule | 3 | 3× | `reportId` |
| `maintenance` | purge sessions, OTPs, idempotency keys, notifications, published outbox; refresh `ekub_discovery_view`; subscription renewals/expiry; KYC re-verification reminders | scheduler (various) | 1 | 3× | `<task>:<date>` |

* **Dead letters:** exhausted jobs move to `<queue>:dlq`, create an alert, and appear in the admin
  operations view. Financial DLQ items are never auto-replayed; an operator replays after diagnosis.
* **Leader-only schedulers:** BullMQ job schedulers are stored in Redis and run once per interval
  across replicas; tick jobs are additionally guarded by `pg_try_advisory_xact_lock(hash(task))`.
* **Time:** schedules are defined in `Africa/Addis_Ababa` (EAT, UTC+3); quiet hours for non-critical
  notifications default 21:00–07:00 EAT.

## 4. Scaling and isolation

* Worker deployments split by queue class: `worker-financial` (payments, payouts, rounds, ledger,
  reconciliation), `worker-notify`, `worker-batch` (files, reports, maintenance). A notification storm
  cannot starve payment processing.
* Provider rate limits enforced with BullMQ group/rate limiter per provider code.
* Redis: dedicated instance for queues (AOF `everysec`, `noeviction`), separate logical DB or instance
  for cache/rate limits (`allkeys-lru`).

## 5. Notifications

### 5.1 Pipeline

```mermaid
sequenceDiagram
  participant D as Domain (outbox event)
  participant N as NotificationsService
  participant DB as notifications table
  participant Q as notifications queue
  participant C as Channel adapter (FCM / SMS)
  D->>N: event e.g. obligation.due
  N->>N: map event → [recipients × template × channels]
  N->>N: apply preferences, quiet hours, locale
  N->>DB: INSERT … ON CONFLICT (dedupe_key, channel) DO NOTHING
  N->>Q: enqueue new rows only
  Q->>C: render template (ICU, am/en) → send
  C-->>DB: SENT / FAILED (+ providerMessageId); delivery receipts → DELIVERED
```

* **Dedupe keys** are semantic, e.g. `reminder:<obligationId>:T-24h`, `payment-confirmed:<paymentId>`,
  `round-opened:<roundId>:<userId>`. A retried event or replayed job cannot double-notify.
* **Templates:** `notification_templates(key, locale, channel, version)`; bodies in ICU MessageFormat;
  variables are non-sensitive (amounts, group name, dates already formatted in Gregorian + Ethiopian
  calendar for `am`). OTP SMS contains only the code and an anti-phishing line ("Digital Ekub will
  never call you for this code"). Amharic SMS uses UCS-2 (70 chars/segment) — templates are length-
  tested per locale.
* **Channels:**
  * Push (FCM): data + notification payload, no PII beyond first name; stale tokens removed on
    `UNREGISTERED`.
  * SMS: `SmsProvider` port (adapters: local aggregator/Ethio Telecom bulk SMS, dev sink). Sender ID
    registration is an operational prerequisite. SMS budget alarms per hour/day to stop SMS-pumping.
  * In-app: the `notifications` row itself (`GET /notifications`).
* **Categories and mandatory channels:** `SECURITY` (always SMS + push), `PAYMENT` (push, SMS for
  confirmations/failures), `ROUND` (push; SMS for final reminder before deadline), `GROUP` (push),
  `MARKETING` (opt-in only, off by default).

### 5.2 Event → notification map (v1)

| Event | Recipient(s) | Channels |
|---|---|---|
| OTP requested | user | SMS (critical queue) |
| New device login, PIN changed, phone changed, refresh reuse | user (old phone too for phone change) | SMS + push |
| Invitation created (DIRECT) | invitee | SMS (+ push if registered) |
| Application approved/rejected/waitlisted | applicant | push |
| New application | organizer + group admins | push |
| Rule change proposed / applied | all active members | push + SMS |
| Round opened | all members | push |
| Reminder T-48h, T-24h, T-2h (unsettled only) | member | push; SMS at T-24h |
| Payment confirmed / failed | payer | push + SMS |
| Attestation requested | counterparty | push + SMS |
| Obligation overdue / defaulted | member; organizer (digest) | push + SMS / push |
| Payout requested / approved / sent / confirmed / failed | recipient; organizer | push (+ SMS on sent/confirmed/failed) |
| Group activated / completed / suspended | all members | push |
| KYC approved / rejected / info requested | user | push + SMS |
| Dispute updates | parties | push |
| Subscription renewal due / failed / expired | organizer | push + SMS |
