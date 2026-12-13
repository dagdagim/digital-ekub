# 11 — Authorization and Permissions Matrix

## 1. Model

```
Decision = PlatformPermission(principal.roles → permissions)   -- coarse, route guard
         ∧ ResourcePolicy(principal, action, resource, state)   -- fine, inside service
         ∧ StepUp / DualControl requirements (per permission flags)
```

* **Platform roles** (table `roles`, assigned in `user_roles`) — who you are on the platform.
* **Group roles** (`memberships.role`) — what you are *inside one group*. The brief lists "Group
  administrator" among platform roles; it is modelled here as a **group-scoped** role because the same
  person can be an admin of one group and a plain member of another.
* "Organizer" exists at both levels: platform role `ORGANIZER` = *eligible to run public/paid-tier
  groups* (KYC L2, verified, subscription); group role `ORGANIZER` = *runs this group*. Any customer
  with KYC ≥ L1 can organize a private group.

### Platform roles

| Role | Kind | Purpose |
|---|---|---|
| `CUSTOMER` | customer | Default for every registered user |
| `ORGANIZER` | customer | Verified organizer: public groups, larger limits, reports (granted after organizer verification) |
| `SUPPORT_AGENT` | staff | Help customers; read limited data; manage disputes (no money) |
| `COMPLIANCE_OFFICER` | staff | KYC review, group verification, risk events, AML reporting |
| `FINANCE_OPERATOR` | staff | Reconciliation, payment investigation, prepare adjustments/refunds (maker) |
| `FINANCE_APPROVER` | staff | Approve payouts, refunds, ledger adjustments (checker) — *added: separates maker and checker* |
| `AUDITOR` | staff | Read-only access to audit logs, ledger, reports — *added: for internal/external audit* |
| `SUPER_ADMIN` | staff | Platform configuration, role management. **Not** a superuser for money: still subject to maker-checker and cannot approve own requests |

## 2. Customer-facing permissions (platform layer)

| Permission | CUSTOMER | ORGANIZER | Extra conditions |
|---|---|---|---|
| `profile:manage_own` | ✓ | ✓ | |
| `kyc:submit_own` | ✓ | ✓ | |
| `payout_account:manage_own` | ✓ S | ✓ S | cooldown applies |
| `ekub:create` (private) | ✓ | ✓ | KYC ≥ L1, plan limit |
| `ekub:create_public` | — | ✓ | KYC L2, organizer verified, `PUBLIC_EKUB_ENABLED` |
| `discovery:browse` | ✓ | ✓ | |
| `application:submit` | ✓ | ✓ | eligibility checks |
| `invitation:accept` | ✓ | ✓ | KYC ≥ group minimum |
| `contribution:pay_own` | ✓ | ✓ | |
| `dispute:open` | ✓ | ✓ | must be party |
| `subscription:manage_own` | ✓ | ✓ | |
| `organizer:reports` | — | ✓ | plan entitlement |

## 3. Group-scoped actions (resource policy)

✓ allowed · — denied · S step-up · *own* only for own membership/obligation

| Action | Group ORGANIZER | GROUP_ADMIN | MEMBER | Non-member |
|---|---|---|---|---|
| View group details & rules | ✓ | ✓ | ✓ | 404 (limited preview with valid invite/application) |
| View member list (display names, standing) | ✓ | ✓ | ✓ | — |
| View member phone numbers | ✓ (masked unless opted in) | ✓ (masked) | — | — |
| Edit name/description | ✓ | ✓ | — | — |
| Edit rules (pre-activation) | ✓ | — | — | — |
| Propose rule change (post-activation) | ✓ | — | — | — |
| Consent to rule change | ✓ *own* | ✓ *own* | ✓ *own* | — |
| Create/revoke invitations | ✓ | ✓ | — | — |
| Review applications | ✓ | ✓ | — | — |
| Assign payout positions | ✓ | — | — | — |
| Change member roles | ✓ | — | — | — |
| Remove member (per policy) | ✓ | ✓ (pre-activation only) | — | — |
| Activate / cancel group | ✓ | — | — | — |
| Post announcements | ✓ | ✓ | — | — |
| View all obligations/contributions | ✓ | ✓ | *own* (+ others' status only) | — |
| Record off-platform payment | *own* | *own* | *own* | — |
| Attest receipt (tracking) | ✓ if designated collector, not for own payment | — | ✓ if round recipient | — |
| Request payout | ✓ | — | — | — |
| Approve custodial payout | — (never) | — | — | — |
| Confirm payout receipt (tracking) | *own payout* S | *own payout* S | *own payout* S | — |
| Generate group reports | ✓ (plan) | ✓ (plan) | own statement | — |

## 4. Staff permissions

✓ allowed · S step-up (TOTP) · D dual control (needs a second, different approver) · R read-only

| Permission | SUPPORT | COMPLIANCE | FIN_OPERATOR | FIN_APPROVER | AUDITOR | SUPER_ADMIN |
|---|---|---|---|---|---|---|
| `users:read` (masked) | ✓ | ✓ | ✓ | ✓ | R | ✓ |
| `users:read_pii` | — | ✓ (audited) | — | — | — | ✓ (audited) |
| `users:suspend` / reinstate | S (security lock only) | S | — | — | — | S |
| `roles:request_grant` | — | — | — | — | — | S |
| `roles:approve` | — | — | — | — | — | S D (≠ requester) |
| `kyc:review` / `kyc:decide` | — | ✓ / S | — | — | R | — |
| `kyc:view_documents` | — | ✓ (audited) | — | — | — | — |
| `groups:read` | ✓ | ✓ | ✓ | ✓ | R | ✓ |
| `groups:verify` / revoke | — | S | — | — | — | — |
| `groups:suspend` / `rounds:suspend` | — | S | S | — | — | S |
| `ekub:terminate` (request) | — | S | — | — | — | — |
| `ekub:terminate` (approve) | — | — | — | S D | — | — |
| `transactions:read` | ✓ (limited) | ✓ | ✓ | ✓ | R | — |
| `transactions:read_raw` (webhook bodies) | — | — | ✓ (audited) | — | — | — |
| `payments:resolve` (NEEDS_REVIEW, maker) | — | — | S | — | — | — |
| `payouts:read` | ✓ | ✓ | ✓ | ✓ | R | — |
| `payouts:approve` | — | — | — | S (D above threshold) | — | — |
| `payouts:execute` / retry | — | — | S (maker) | S (checker) | — | — |
| `refunds:request` | ✓ (via dispute) | — | ✓ | — | — | — |
| `refunds:approve` | — | — | — | S | — | — |
| `ledger:read` | — | — | ✓ | ✓ | R | — |
| `ledger:request_adjustment` | — | — | S | — | — | — |
| `ledger:approve_adjustment` | — | — | — | S D | — | — |
| `recon:run` / `recon:resolve` | — | — | ✓ / S | — | R | — |
| `disputes:read` / assign / note | ✓ | ✓ | ✓ | — | R | — |
| `disputes:resolve` | S (non-financial outcomes) | S | S | — | — | — |
| `disputes:block_payout` | — | S | S | — | — | — |
| `risk:read` / `risk:action` | — | ✓ / S | ✓ / — | — | R | — |
| `fees:manage` (draft) | — | — | ✓ | — | — | ✓ |
| `fees:activate` | — | — | — | S D | — | — |
| `subscriptions:manage` | — | — | ✓ | — | — | ✓ |
| `config:read` / `config:request_change` | — | — | — | — | R | ✓ / S |
| `config:approve_change` (sensitive keys) | — | — | — | S (financial keys) | — | S D (≠ requester) |
| `audit:read` / export | — | ✓ | ✓ (financial) | ✓ (financial) | ✓ | ✓ |
| `reports:generate` | ✓ (operational) | ✓ | ✓ | ✓ | ✓ | ✓ |

## 5. Hard rules enforced in code and database

1. Nobody approves their own request (DB triggers on `payout_approvals`, `approval_decisions`).
2. A payout recipient never approves or executes their own payout (DB trigger).
3. Staff accounts cannot hold memberships (service check + `kind` validation).
4. `SUPER_ADMIN` cannot bypass maker-checker, edit ledger rows or read audit logs without audit.
5. Every 🔒 permission flagged `requiresStepUp` in `permissions` is enforced by `StepUpGuard`; every
   `requiresDualControl` permission routes through `ApprovalRequest`.
6. Customer APIs return 404 (not 403) for resources in groups the caller does not belong to.
7. Authorization decisions (allow and deny) for staff actions are audit-logged.

## 6. Test strategy for authorization

A generated test matrix: for each route × each role/group-role fixture, assert the expected status
(200/201/202/204 vs 403/404). The matrix is declared once (`authz-matrix.spec.ts`) from this document
and fails CI on any drift, new unmapped route, or unexpected allow.
