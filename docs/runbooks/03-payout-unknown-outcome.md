# Payout with an unknown outcome

**Signals:** `PAYOUTS_PAST_SLA` (submitted payouts with no final status), payout `NEEDS_REVIEW`,
recipient dispute `PAYOUT_NOT_RECEIVED`.

## Rules

* Never resend a disbursement whose outcome is unknown. A second send can pay twice.
* The payout stays `SUBMITTED`/`NEEDS_REVIEW` until the provider answers or reconciliation proves
  the result.

## Diagnose

1. `GET /admin/payouts/:id` — request, approvals, provider reference, attempts.
2. Query the provider portal by our reference. Check the next statement.

## Act

| Finding | Action |
|---|---|
| Provider paid | The status job or reconciliation confirms it; the round completes |
| Provider did not pay and confirms it in writing | `POST /admin/payouts/:id/retry` (step-up) — a new attempt with a new reference |
| Tracking group, recipient disputes receipt | Resolve the dispute with `payoutAction: CONFIRM_PAID` (evidence of payment) or `VOID` (round goes back to payout pending) |

Pause payouts for the whole platform only if many payouts at one provider are affected.

## Close

Payout `CONFIRMED` or `FAILED` with the reason, round state consistent, recipient told.
