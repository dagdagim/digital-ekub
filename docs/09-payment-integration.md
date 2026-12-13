# 09 — Payment Integration Architecture

## 1. Position

No provider is assumed available. Each integration needs a signed contract, API credentials, the
provider's technical onboarding, and — for custodial flows — the legal authorisation described in
[17](17-open-decisions.md). Until then, only the `sandbox` adapter runs, and only outside production.

Recommended sequence (see [01 §5](01-technical-architecture.md#5-technology-stack-confirmed-with-versions-to-pin-in-phase-2)):
1. One licensed Ethiopian payment **aggregator** (single contract → Telebirr, CBE Birr, M-PESA, cards).
2. Direct Telebirr and M-PESA Ethiopia adapters when volume or pricing justifies them.
3. CBE / other banks for disbursement to bank accounts.

## 2. Port and adapters (hexagonal)

```ts
// payments/infrastructure/providers/provider.port.ts
export interface PaymentProviderAdapter {
  readonly code: string;                         // 'AGGREGATOR_X' | 'TELEBIRR' | 'MPESA_ET' | 'CBE' | 'SANDBOX'
  readonly capabilities: {
    collection: boolean; disbursement: boolean; refund: boolean;
    statusQuery: boolean; statementApi: boolean; pushPrompt: boolean; redirectCheckout: boolean;
  };

  initiateCollection(req: CollectionRequest): Promise<CollectionInitiated>;
  queryCollection(ref: ProviderRefs): Promise<ProviderStatusResult>;

  initiateDisbursement(req: DisbursementRequest): Promise<DisbursementInitiated>;
  queryDisbursement(ref: ProviderRefs): Promise<ProviderStatusResult>;

  refund?(req: RefundRequest): Promise<RefundInitiated>;

  /** Verifies authenticity and parses. Must not throw on unknown event types — returns IGNORED. */
  parseWebhook(raw: RawWebhook): Promise<ParsedWebhook>;   // { authentic, eventId, refs, claimedStatus, amount, currency }

  fetchStatement?(period: Period): Promise<StatementLine[]>;
}

export type ProviderStatusResult = {
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED' | 'REVERSED' | 'UNKNOWN';
  providerReference?: string;
  amount?: bigint; currency?: 'ETB';
  rawStatus: string;               // kept for evidence
  occurredAt?: Date;
};
```

* Adapters translate; they contain **no business rules**. `PaymentsService` owns the state machine,
  idempotency, ledger calls and events.
* Each adapter has: contract tests against recorded provider fixtures, a signature-verification test
  suite (valid, tampered, replayed, wrong key), and timeout/5xx behaviour tests.
* Registry: `ProviderRegistry.get(code)` returns an adapter only if `payment_providers.isEnabled` and
  the code is in `PAYMENT_PROVIDERS_ENABLED`; `LIVE` environment requires `contractRef` (DB CHECK).

### Provider-specific notes (to confirm during onboarding)

| Provider | Likely collection UX | Auth/signing (typical, verify with provider docs) | Notes |
|---|---|---|---|
| Aggregator | Hosted checkout / push | API key + HMAC-signed webhooks | Fastest contracted path; confirm settlement timing and who holds funds |
| Telebirr | In-app/H5 checkout, app switch | Request signing with merchant keys; encrypted payloads | Merchant onboarding with Ethio Telecom; short-code ownership |
| M-PESA Ethiopia | STK-style push to phone | OAuth client credentials + callback URL | Callback reliability → rely on status query |
| CBE | Bank transfer / CBE Birr | Per bank agreement | Likely primary for bank disbursement |

These are assumptions to be replaced by the provider's real specification at onboarding; the port
abstracts all of them.

## 3. Payment transaction state machine

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> PENDING_PROVIDER: provider accepted initiation
  CREATED --> FAILED: initiation rejected (definitive)
  PENDING_PROVIDER --> SUCCEEDED: verified by status query
  PENDING_PROVIDER --> FAILED: verified failure
  PENDING_PROVIDER --> EXPIRED: TTL passed, provider shows not paid
  PENDING_PROVIDER --> CANCELLED: user cancelled at provider (verified)
  SUCCEEDED --> REVERSED: provider-evidenced reversal/chargeback
  FAILED --> NEEDS_REVIEW: later evidence of success
  EXPIRED --> NEEDS_REVIEW: later evidence of success
  SUCCEEDED --> NEEDS_REVIEW: contradicting evidence
  NEEDS_REVIEW --> SUCCEEDED: operator resolution (evidence + approval)
  NEEDS_REVIEW --> FAILED: operator resolution
```

**Precedence rule for asynchronous evidence:** a status may move only "forward" in this graph.
`SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED`, `REVERSED` are terminal for automation; any
contradiction routes to `NEEDS_REVIEW` (human), never auto-flips. Every transition writes a
`payment_transaction_events` row with source (`API`, `WEBHOOK`, `STATUS_POLL`, `RECONCILIATION`,
`STAFF`).

**What counts as success:** an authenticated provider signal (webhook with valid signature *or*
authenticated status-query response) **and** a server-initiated status query confirming
`SUCCEEDED` with matching `reference`, `amount`, `currency` (and payer MSISDN where available).
Webhook alone is never enough; client-side redirects never count.

## 4. Webhook pipeline

```mermaid
flowchart LR
  A["POST /payments/webhooks/:provider"] --> B{"Body ≤ 64 KB?<br/>provider enabled?"}
  B -- no --> X[400/404]
  B -- yes --> C["adapter.parseWebhook()<br/>signature + timestamp tolerance ±5 min"]
  C -- invalid --> D["store SIGNATURE_INVALID<br/>RiskEvent WEBHOOK_FORGERY<br/>401"]
  C -- valid --> E["INSERT payment_webhooks<br/>(unique eventId / payloadHash)"]
  E -- duplicate --> F["status DUPLICATE → 200"]
  E -- new --> G["enqueue payments.process-webhook<br/>jobId = paymentId → 200"]
  G --> H["worker: match reference → payment"]
  H -- unmatched --> I["UNMATCHED → recon / suspense review"]
  H -- matched --> J["adapter.queryCollection() — authoritative"]
  J --> K["state machine transition in DB txn<br/>+ ledger + outbox"]
```

* The raw body is stored encrypted **before** parsing results are trusted, for evidence and replay.
* Responding `200` quickly (after durable insert) prevents provider retry storms; processing is
  idempotent so provider retries are harmless.
* Replay protection: event-id uniqueness + payload-hash uniqueness + timestamp tolerance where the
  provider signs a timestamp.
* Optional provider IP allow-listing at the WAF as defence in depth (never the only control).

## 5. Outbound calls: resilience

| Concern | Policy |
|---|---|
| Timeouts | Connect 3 s, total 15 s (initiation), 10 s (status) |
| Retries | Status queries: retry with jittered backoff. **Initiation and disbursement: never blind-retry**; on timeout, query status using our `reference` first (providers must accept our reference as idempotency key — onboarding requirement) |
| Circuit breaker | Per provider (opossum-style): opens after 50% failures over 20 calls/60 s; `paymentOptions` then hides the provider and `/pay` returns `503 PROVIDER_UNAVAILABLE` |
| Idempotency at provider | Our `payment_transactions.reference` is sent as the merchant reference; unique per attempt |
| mTLS / pinning | Where the provider supports it |
| Secrets | Fetched from secret manager at boot by `secretRef`; rotated without deploy; never logged |

## 6. Disbursement specifics

* Disbursement requests carry the recipient account from `payout_accounts` (decrypted in memory only
  for the call), never from the client request.
* Before submitting, the worker re-runs eligibility and checks `system_config.payouts.paused`.
* Daily and per-transaction limits per provider and per recipient (config) — exceeding them sends the
  payout to manual review rather than splitting it automatically.
* Name-check APIs (if offered by the provider) are called when the payout account is added, not at
  payout time, to avoid surprises.

## 7. Sandbox adapter (non-production only)

* Implements the full port with deterministic behaviours keyed by amount suffix (e.g. `.01` → fail,
  `.02` → timeout then success, `.03` → duplicate webhooks, `.04` → amount mismatch) to drive tests
  and demos.
* Signs its webhooks exactly like a real provider so the verification path is exercised.
* Boot guard: if `NODE_ENV=production` and the sandbox adapter is registered or enabled, the process
  exits with an error. CI has a test that asserts this.

## 8. Go-live checklist per provider

1. Signed contract and `contractRef` recorded; legal sign-off for the operating mode.
2. Credentials in secret manager; rotation procedure documented.
3. Webhook URL registered; signature keys exchanged; IP ranges recorded.
4. Contract test suite green against provider sandbox; recorded fixtures updated.
5. Status query, reversal and statement retrieval verified.
6. Reconciliation run against a full sandbox day with zero unexplained mismatches.
7. Limits configured; monitoring dashboards and alerts live; runbook written.
8. Controlled pilot (small groups, low caps) with daily manual reconciliation review.
