# Payment provider outage

**Signals:** provider failure rate > 20 % for 15 min, no successes for 30 min in business hours,
`PAYMENTS_STUCK` (payments in `PENDING_PROVIDER` longer than `OPS_STUCK_PAYMENT_MINUTES`).

## First five minutes

1. Acknowledge the alert. Check the provider's status page and support line.
2. `GET /admin/transactions?status=PENDING_PROVIDER` — size of the backlog (group by provider).
3. If disbursements are affected, pause payouts (`PUT /admin/config/payouts.paused`, immediate).

## Contain

* Take the provider out of `PAYMENT_PROVIDERS_ENABLED` (config change + rolling restart) so new
  payments go to other providers. Members see the remaining providers at checkout.
* Do **not** mark payments failed by hand. The status-query job keeps polling; unknown outcomes
  are never resent (ADR 0003 §5).

## Recover

1. When the provider is back, re-enable it and run `POST /admin/operations/monitor/run`.
2. Payments that expired while it was down settle late if the provider confirms them; late
   money goes to suspense and appears in reconciliation ([05](05-reconciliation-mismatch.md)).
3. Replay any dead-lettered `payments`/`payouts` jobs ([00](00-alerts-and-fire-drill.md)).
4. Resume payouts through the second approver.

## Close

Reconciliation for the outage window shows no unexplained items. Post the customer notice
resolution ([14](14-incident-communication.md)).
