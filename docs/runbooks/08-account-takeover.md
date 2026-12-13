# Suspected account takeover

**Signals:** refresh-token reuse detected (all sessions revoked automatically), a user reporting
activity they did not do, unusual payout-account change followed by a payout request.

## Contain (minutes)

1. `POST /admin/users/:id/suspend` with `reasonCode: ACCOUNT_TAKEOVER_SUSPECTED` — every session is
   revoked and access tokens stop at once.
2. `POST /admin/risk-events` — manual hold on the user: payouts to them are blocked.
3. If a payout is pending for them, reject it (`POST /admin/payouts/:id/reject`).

## Investigate

* `GET /admin/audit-logs?actorId=<userId>` — logins, device changes, PIN resets, payout-account
  changes and their IPs.
* `GET /admin/users/:id?unmask=true` (compliance, audited) to contact the owner on the verified
  phone — never on a number given by the caller.

## Restore

1. Owner re-verifies (KYC re-check if the payout account changed).
2. `POST /admin/users/:id/reinstate`; the owner resets their PIN on first login.
3. Release the hold (`PATCH /admin/risk-events/:id` → `ACTIONED`). The new-device payout hold
   still applies (NEW_DEVICE_PAYOUT_HOLD_HOURS).

## Close

Any money lost is handled through a dispute and refund; incident note in the audit reason.
