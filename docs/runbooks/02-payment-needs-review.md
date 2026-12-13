# Payment stuck in NEEDS_REVIEW

**Signal:** `NEEDS_REVIEW_BACKLOG` (more than `OPS_NEEDS_REVIEW_ALERT_COUNT` items) or any new item
in the finance queue.

A payment is `NEEDS_REVIEW` when our server-side query disagreed with what we expected (amount,
currency, reference), or a success arrived for an obligation that was already settled.

## Diagnose

1. `GET /admin/transactions/:id` — events timeline, provider status raw, failure code.
2. `GET /admin/transactions/:id/webhooks/:webhookId/raw` — the original delivery (audited).
3. Compare with the provider portal for the same `providerReference`.

## Act

| Finding | Action |
|---|---|
| Provider confirms success, amount matches | Wait for reconciliation to match it; it settles from suspense through the normal journal |
| Amount differs | Leave the contribution unsettled; ledger adjustment (`POST /admin/ledger/adjustments`, second approver) or refund the difference (`POST /admin/refunds`) |
| Duplicate success for a settled obligation | Refund the duplicate (`POST /admin/refunds`, second approver) |
| Provider says failed | Nothing moves; the member pays again |

Every action is audited; write the provider ticket number in the reason.

## Close

The transaction is out of `NEEDS_REVIEW`, the trial balance is balanced, the member has been told
the outcome (dispute message or support reply).
