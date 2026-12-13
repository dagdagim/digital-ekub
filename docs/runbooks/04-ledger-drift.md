# Ledger drift detected

**Signals:** integrity job failure (`LEDGER_INTEGRITY_FAILURE` or `LEDGER_PROJECTION_DRIFT`), alert
`PAYOUTS_PAUSED` raised by the monitor, CRITICAL page.

The integrity job pauses payouts automatically. Collections continue (money in is safe to record).

## First five minutes

1. Confirm payouts are paused: `GET /admin/config` → `payouts.paused`.
2. `GET /admin/ledger/trial-balance?book=CUSTODY` and `?book=TRACKING`.
3. Freeze deploys until the cause is known.

## Diagnose

* `POST /admin/ledger/integrity-check` re-runs the check and lists offending accounts.
* Projection drift (balances table vs. journal lines): a bug or an interrupted write. The journal
  is the truth; balances are rebuilt from it.
* Journal imbalance (debits ≠ credits): should be impossible (DB constraint); treat as a security
  incident — check `GET /admin/audit/chain-status` and direct database access logs.

## Fix

* Correct with a ledger adjustment (`POST /admin/ledger/adjustments`, maker-checker), never by
  editing rows. Reference the incident in the reason.
* Re-run the integrity check until it passes.

## Resume

`PUT /admin/config/payouts.paused` `{"paused":false}` → a second approver decides the request.
The monitor resolves the `PAYOUTS_PAUSED` alert on its next run.
