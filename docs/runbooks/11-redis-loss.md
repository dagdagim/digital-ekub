# Redis loss

**Signals:** Redis health check failing, queues stalled, rate limiting disabled warnings.

Redis is not a source of truth. It holds queues, caches, rate-limit counters and dev sinks.

1. Restore Redis (managed failover or a new instance). AOF shortens recovery of in-flight jobs.
2. Restart workers: on boot every queue re-registers its schedulers (ops monitor, dispute SLA,
   risk rules, reminders, dispatch sweep, outbox relay).
3. The database ticks rebuild the work:
   * the outbox relay re-sends unrelayed events;
   * the dispatch sweep re-enqueues `PENDING` notifications that are due;
   * the reminder planner recomputes reminders (deduplicated by key);
   * payment and payout status jobs pick up non-final items from the database.
4. Sessions on the revocation deny-list may be valid again until their access tokens expire
   (≤ 15 min). If the loss coincides with a security incident, revoke the affected sessions again.
5. Run `POST /admin/operations/monitor/run` and check `GET /admin/operations/queues`.
