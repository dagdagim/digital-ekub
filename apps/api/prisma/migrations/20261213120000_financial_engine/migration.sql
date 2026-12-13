-- =============================================================================
-- Phase 4 — financial engine (docs/07, docs/08, docs/09)
-- =============================================================================

-- A subscription awaiting its first verified payment (POST /subscriptions → invoice OPEN).
-- Not "live": uq_subscription_live covers TRIALING/ACTIVE/PAST_DUE only.
ALTER TYPE "SubscriptionStatus" ADD VALUE IF NOT EXISTS 'PENDING' BEFORE 'TRIALING';

-- Sequential invoice numbers (INV-<year>-<n>): a sequence never hands out a number twice,
-- even under concurrent inserts or rolled-back transactions (gaps are allowed and audited).
CREATE SEQUENCE IF NOT EXISTS invoice_number_seq AS bigint START 1;

-- Pending payments the poller must look at, oldest first.
CREATE INDEX IF NOT EXISTS ix_payments_pending_poll ON payment_transactions (created_at)
  WHERE status IN ('CREATED', 'PENDING_PROVIDER');

-- Submitted disbursements awaiting confirmation.
CREATE INDEX IF NOT EXISTS ix_payouts_submitted ON payouts (submitted_at) WHERE status = 'SUBMITTED';

-- -----------------------------------------------------------------------------
-- Runtime database role (LED-05). The API and worker log in as a member of
-- ekub_runtime in staging/production; migrations run as the schema owner. The
-- runtime role can never rewrite history: no UPDATE/DELETE/TRUNCATE on the
-- append-only tables, on top of the forbid_mutation() triggers.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ekub_runtime') THEN
    CREATE ROLE ekub_runtime NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO ekub_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ekub_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ekub_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ekub_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ekub_runtime;

REVOKE UPDATE, DELETE, TRUNCATE
  ON ledger_entries, ledger_transactions, audit_logs, payment_transaction_events
  FROM ekub_runtime;

-- -----------------------------------------------------------------------------
-- One in-flight or successful collection per obligation. NEEDS_REVIEW leaves the
-- index: a late success on an already-replaced payment must still be recordable
-- (its money goes to suspense); the obligation status guards new payments.
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS uq_payment_active_per_obligation;
CREATE UNIQUE INDEX uq_payment_active_per_obligation ON payment_transactions (obligation_id)
  WHERE obligation_id IS NOT NULL AND direction = 'COLLECTION'
    AND status IN ('CREATED','PENDING_PROVIDER','SUCCEEDED');
