# ADR 0002 — Phase 3 Ekub implementation choices

* **Status:** accepted (Phase 3, 2026-12-13)
* **Owners:** backend leads

## Context

Building the Ekub lifecycle (docs/05, docs/06) surfaced a few points the documents left open
or that needed a firmer rule in code.

## Decisions

1. **Rules can be edited in DRAFT, RECRUITING and READY.** An edit replaces the DRAFT rules
   row and its agreement hash, clears every member's confirmation and moves READY back to
   RECRUITING, so nobody is held to terms they did not see. In PENDING_REVIEW, edits return
   `INVALID_GROUP_STATE`: staff review the exact terms submitted. From ACTIVE on, edits return
   `RULES_LOCKED_USE_PROPOSAL`, and a database trigger refuses updates to ACTIVE rule versions.
2. **Two read routes were added beyond docs/05:** `GET /ekubs/:id/rule-changes` and
   `GET /rule-changes/:id`. Members need to see what they are asked to consent to. Both return
   404 to non-members.
3. **No exit or removal after activation** (open decision D-17, safe default). Before
   activation the organizer can remove members and members can leave; afterwards both return
   `EXIT_NOT_PERMITTED_BY_POLICY` / `REMOVAL_NOT_PERMITTED` until a policy is decided.
4. **Stale groups are cancelled.** A group that has not activated 7 days after its start
   date is cancelled by the round tick, and its memberships, invitations and applications
   are closed.
5. **Rule changes only affect rounds that have not started.** Applying a proposal regenerates
   SCHEDULED rounds and their obligations from the first scheduled round's start date; rounds
   already collecting keep the terms they opened with. Financial fields need unanimous
   consent. Fields fixed at activation (member count, number of rounds, start date, payout
   allocation method, contribution collector, minimum KYC level, join approval, timezone,
   currency) cannot be proposed (`RULE_CHANGE_NOT_ALLOWED`).
6. **Public groups need a plan that includes them,** in addition to L2 KYC and the
   `ekub:create_public` permission (`PLAN_LIMIT_REACHED` otherwise).
7. **Discovery reads a materialized view** refreshed concurrently every 60 s, and within about
   2 s after group or membership events (debounced through the outbox and maintenance queue).

## Consequences

- The SEC-01 matrix lists both extra routes. The OpenAPI contract includes them.
- D-17 stays open in docs/17. Changing it needs a ledger-aware exit settlement (Phase 4+).
