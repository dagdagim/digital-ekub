# Reconciliation mismatch

**Signals:** `RECON_UNRESOLVED_AGED` (records older than `OPS_RECON_UNRESOLVED_HOURS`), critical
mismatch that paused payouts.

## Diagnose

`GET /admin/reconciliation/records?resolution=UNRESOLVED` — each record has a `result`:

| Result | Usual cause | Resolution |
|---|---|---|
| `MISSING_AT_PROVIDER` | We think it succeeded, statement does not show it | Query provider; if never settled, reverse through an adjustment |
| `MISSING_INTERNAL` | Provider shows money we never recorded | Find the payer; record via suspense and settle or refund |
| `AMOUNT_MISMATCH` | Partial capture, fee taken from principal | Adjustment for the difference, or refund |
| `STATUS_MISMATCH` | Late webhook | Usually resolves on the next status query |
| `DUPLICATE` | The provider settled the same reference twice | Refund the duplicate |

## Act

`POST /admin/reconciliation/records/:id/resolve` with `RESOLVED_NO_ACTION`, `RESOLVED_ADJUSTED` or `ESCALATED` and the evidence. Group payouts
blocked by an unresolved record unblock when it resolves.

## Close

No unresolved records older than 48 h; suspense account back to its expected balance.
