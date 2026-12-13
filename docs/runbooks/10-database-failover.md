# Database failover

**Signals:** readiness probe failing on the database, connection errors, 5xx spike.

1. Confirm the managed PostgreSQL failover state in the provider console. Failover is automatic;
   expect 30–120 s of errors.
2. API and workers reconnect through the pool; if they do not within 2 minutes, restart them
   (rolling).
3. After recovery:
   * `POST /admin/operations/monitor/run` and `GET /admin/operations/queues`.
   * `POST /admin/ledger/integrity-check` — the journal is transactional, so drift is not expected.
   * The outbox relays anything committed before the failover; nothing committed is lost.
4. If the primary is lost and PITR is needed (RPO ≤ 5 min): restore into a new instance, point
   the services at it, then run reconciliation for the gap window — provider statements are the
   source for any payments made during the lost minutes.

Close with a DR note: duration, data loss (if any), follow-ups.
