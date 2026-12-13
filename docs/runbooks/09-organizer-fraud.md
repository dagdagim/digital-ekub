# Organizer fraud report

**Signals:** disputes `ORGANIZER_MISCONDUCT` / `PAYOUT_NOT_RECEIVED` against one organizer, risk
event `ORGANIZER_DISPUTE_CLUSTER` (blocking hold on the group).

## Contain

1. The cluster rule already holds the group's payouts. For a single serious report, block the
   payout on the dispute (`POST /admin/disputes/:id/block-payout`, compliance) or place a manual
   hold on the group.
2. If money is at risk across several groups, suspend the organizer's groups
   (`POST /admin/groups/:id/suspend`) and the user.

## Investigate

* `GET /admin/disputes?groupId=…` and each dispute's evidence (view links are audited).
* Group activity, contributions and payouts: `POST /admin/reports` (`TRANSACTIONS`, `PAYOUTS`,
  `DISPUTES` for the group).
* Tracking groups: the platform can only act on records and holds; money outside the platform is
  advisory (D-25). Say so in the resolution summary.

## Resolve

* Resolve each dispute with a code and a summary the members can read; refunds for custodial
  money go through the refund approval.
* Release or keep holds (`PATCH /admin/risk-events/:id`) with a note.
* Revoke verification for public groups (`POST /admin/groups/:id/revoke-verification`).
