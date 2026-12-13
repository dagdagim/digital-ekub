-- =============================================================================
-- Digital Ekub — integrity constraints Prisma cannot express
-- Applied as hand-written SQL inside Prisma migrations (Phase 2).
-- Column names assume the snake_case @map added by prisma-case-format.
-- Every rule here has an integration test in apps/api/test/integration/db/.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. CHECK constraints: money, quantities, enum combinations
-- -----------------------------------------------------------------------------
ALTER TABLE ledger_entries        ADD CONSTRAINT chk_entry_amount_positive   CHECK (amount > 0);
ALTER TABLE ledger_entries        ADD CONSTRAINT chk_entry_currency_etb      CHECK (currency = 'ETB');
ALTER TABLE ekub_rules            ADD CONSTRAINT chk_rules_amount_positive   CHECK (contribution_amount > 0);
ALTER TABLE ekub_rules            ADD CONSTRAINT chk_rules_members           CHECK (max_members BETWEEN 2 AND 500);
ALTER TABLE ekub_rules            ADD CONSTRAINT chk_rules_rounds            CHECK (number_of_rounds = max_members); -- v1 (D-18)
ALTER TABLE ekub_rules            ADD CONSTRAINT chk_rules_late_fee CHECK (
       (late_fee_type = 'NONE'         AND late_fee_amount IS NULL AND late_fee_basis_points IS NULL)
    OR (late_fee_type = 'FIXED'        AND late_fee_amount > 0     AND late_fee_basis_points IS NULL)
    OR (late_fee_type = 'BASIS_POINTS' AND late_fee_basis_points BETWEEN 1 AND 1000 AND late_fee_amount IS NULL));
ALTER TABLE contribution_obligations ADD CONSTRAINT chk_obl_amounts CHECK (amount_due > 0 AND late_fee_due >= 0);
ALTER TABLE contributions         ADD CONSTRAINT chk_contrib_amount          CHECK (amount > 0);
ALTER TABLE contributions         ADD CONSTRAINT chk_contrib_evidence CHECK (
       (evidence_class IN ('PROVIDER_VERIFIED','PARTNER_VERIFIED') AND payment_transaction_id IS NOT NULL)
    OR (evidence_class = 'MUTUAL_ATTESTATION' AND payment_transaction_id IS NULL AND off_platform_method IS NOT NULL));
ALTER TABLE payment_transactions  ADD CONSTRAINT chk_pay_amounts CHECK (
    amount > 0 AND customer_fee_amount >= 0 AND total_amount = amount + customer_fee_amount);
ALTER TABLE payout_requests       ADD CONSTRAINT chk_payout_req_amount       CHECK (amount > 0 AND required_approvals >= 1);
ALTER TABLE payouts               ADD CONSTRAINT chk_payout_amount           CHECK (amount > 0);
ALTER TABLE refund_requests       ADD CONSTRAINT chk_refund_amount           CHECK (amount > 0);
ALTER TABLE invoices              ADD CONSTRAINT chk_invoice_total           CHECK (total = subtotal + tax_amount AND subtotal >= 0);
ALTER TABLE fee_schedules         ADD CONSTRAINT chk_fee_active_needs_legal  CHECK (status <> 'ACTIVE' OR legal_approval_ref IS NOT NULL);
ALTER TABLE payment_providers     ADD CONSTRAINT chk_live_needs_contract     CHECK (environment <> 'LIVE' OR contract_ref IS NOT NULL);
ALTER TABLE users                 ADD CONSTRAINT chk_customer_phone CHECK (
    kind <> 'CUSTOMER' OR phone_e164 IS NOT NULL OR anonymised_at IS NOT NULL);
ALTER TABLE users                 ADD CONSTRAINT chk_phone_format CHECK (
    phone_e164 IS NULL OR phone_e164 ~ '^\+251[79][0-9]{8}$');
ALTER TABLE invitations           ADD CONSTRAINT chk_invite_uses CHECK (use_count >= 0 AND use_count <= max_uses);

-- -----------------------------------------------------------------------------
-- 2. Partial unique indexes (business uniqueness)
-- -----------------------------------------------------------------------------
-- One live membership per user per group.
CREATE UNIQUE INDEX uq_membership_live ON memberships (group_id, user_id)
  WHERE status IN ('PENDING_CONFIRMATION','CONFIRMED','ACTIVE','SUSPENDED');

-- One open application per user per group.
CREATE UNIQUE INDEX uq_application_open ON membership_applications (group_id, applicant_id)
  WHERE status IN ('SUBMITTED','UNDER_REVIEW','WAITLISTED');

-- One active grant of a role per user.
CREATE UNIQUE INDEX uq_user_role_active ON user_roles (user_id, role_id) WHERE revoked_at IS NULL;

-- At most one CONFIRMED contribution per obligation (no double settlement).
CREATE UNIQUE INDEX uq_contribution_confirmed ON contributions (obligation_id) WHERE status = 'CONFIRMED';

-- At most one in-flight or successful collection per obligation (no double charge).
CREATE UNIQUE INDEX uq_payment_active_per_obligation ON payment_transactions (obligation_id)
  WHERE obligation_id IS NOT NULL AND direction = 'COLLECTION'
    AND status IN ('CREATED','PENDING_PROVIDER','SUCCEEDED','NEEDS_REVIEW');

-- One live payout request per round; one non-failed execution attempt per request.
CREATE UNIQUE INDEX uq_payout_request_live ON payout_requests (round_id)
  WHERE status NOT IN ('REJECTED','CANCELLED','FAILED');
CREATE UNIQUE INDEX uq_payout_attempt_live ON payouts (payout_request_id)
  WHERE status NOT IN ('FAILED','REVERSED');

-- One OPEN rule-change proposal per group.
CREATE UNIQUE INDEX uq_rule_proposal_open ON rule_change_proposals (group_id) WHERE status = 'OPEN';

-- One ACTIVE rules version per group.
CREATE UNIQUE INDEX uq_rules_active ON ekub_rules (group_id) WHERE status = 'ACTIVE';

-- One live subscription per organizer.
CREATE UNIQUE INDEX uq_subscription_live ON subscriptions (user_id)
  WHERE status IN ('TRIALING','ACTIVE','PAST_DUE');

-- One default payout account per user.
CREATE UNIQUE INDEX uq_payout_account_default ON payout_accounts (user_id) WHERE is_default AND disabled_at IS NULL;

-- One active fee schedule version per code.
CREATE UNIQUE INDEX uq_fee_schedule_active ON fee_schedules (code) WHERE status = 'ACTIVE';

-- Outbox relay scan.
CREATE INDEX ix_outbox_unpublished ON outbox_events (occurred_at) WHERE published_at IS NULL;

-- Audit log time scans (append-only, large).
CREATE INDEX ix_audit_occurred_brin ON audit_logs USING brin (occurred_at);

-- -----------------------------------------------------------------------------
-- 3. Ledger: immutability and balancing
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only (% forbidden)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END $$;

CREATE TRIGGER trg_ledger_entries_immutable
  BEFORE UPDATE OR DELETE ON ledger_entries FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER trg_ledger_txn_immutable
  BEFORE UPDATE OR DELETE ON ledger_transactions FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER trg_tx_events_immutable
  BEFORE UPDATE OR DELETE ON payment_transaction_events FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Every ledger transaction must balance (Σdebits = Σcredits), have ≥ 2 entries,
-- and stay within a single book. Checked at COMMIT (deferred) so entries can be
-- inserted one by one inside the posting transaction.
CREATE OR REPLACE FUNCTION assert_ledger_txn_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_debits  bigint;
  v_credits bigint;
  v_count   int;
  v_books   int;
BEGIN
  SELECT COALESCE(SUM(CASE WHEN e.direction = 'DEBIT'  THEN e.amount END), 0),
         COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount END), 0),
         COUNT(*),
         COUNT(DISTINCT a.book)
    INTO v_debits, v_credits, v_count, v_books
    FROM ledger_entries e
    JOIN ledger_accounts a ON a.id = e.account_id
   WHERE e.transaction_id = NEW.transaction_id;

  IF v_count < 2 OR v_debits <> v_credits OR v_books <> 1 THEN
    RAISE EXCEPTION 'Unbalanced ledger transaction % (debits=%, credits=%, entries=%, books=%)',
      NEW.transaction_id, v_debits, v_credits, v_count, v_books
      USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (SELECT 1 FROM ledger_transactions t JOIN ledger_accounts a ON a.book <> t.book
              JOIN ledger_entries e ON e.account_id = a.id AND e.transaction_id = t.id
             WHERE t.id = NEW.transaction_id) THEN
    RAISE EXCEPTION 'Ledger transaction % posts to an account outside its book', NEW.transaction_id;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER trg_ledger_balanced
  AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_ledger_txn_balanced();

-- Balance projection may never go negative for accounts that disallow it.
CREATE OR REPLACE FUNCTION assert_balance_non_negative() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.balance < 0 AND NOT (SELECT allow_negative FROM ledger_accounts WHERE id = NEW.account_id) THEN
    RAISE EXCEPTION 'Ledger account % would go negative (%)', NEW.account_id, NEW.balance
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_balance_non_negative
  BEFORE INSERT OR UPDATE ON ledger_account_balances
  FOR EACH ROW EXECUTE FUNCTION assert_balance_non_negative();

-- -----------------------------------------------------------------------------
-- 4. Maker-checker: approver must differ from requester
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_payout_approver_differs() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.approver_id = (SELECT requested_by_id FROM payout_requests WHERE id = NEW.payout_request_id) THEN
    RAISE EXCEPTION 'Maker-checker violation: requester cannot approve payout request %', NEW.payout_request_id
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.approver_id = (SELECT m.user_id FROM payout_requests r JOIN memberships m ON m.id = r.recipient_membership_id
                         WHERE r.id = NEW.payout_request_id) THEN
    RAISE EXCEPTION 'Conflict of interest: recipient cannot approve own payout %', NEW.payout_request_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_payout_approver_differs
  BEFORE INSERT ON payout_approvals FOR EACH ROW EXECUTE FUNCTION assert_payout_approver_differs();

CREATE OR REPLACE FUNCTION assert_generic_approver_differs() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.approver_id = (SELECT requested_by_id FROM approval_requests WHERE id = NEW.approval_request_id) THEN
    RAISE EXCEPTION 'Maker-checker violation on approval request %', NEW.approval_request_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_generic_approver_differs
  BEFORE INSERT ON approval_decisions FOR EACH ROW EXECUTE FUNCTION assert_generic_approver_differs();

-- -----------------------------------------------------------------------------
-- 5. Rules immutability: an ACTIVE/SUPERSEDED rules version cannot change
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_rules_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IN ('ACTIVE','SUPERSEDED') THEN
    -- Only the ACTIVE -> SUPERSEDED status flip is allowed.
    IF NOT (OLD.status = 'ACTIVE' AND NEW.status = 'SUPERSEDED'
            AND (to_jsonb(NEW) - 'status') = (to_jsonb(OLD) - 'status')) THEN
      RAISE EXCEPTION 'Rules version % is frozen', OLD.id USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_rules_frozen
  BEFORE UPDATE ON ekub_rules FOR EACH ROW EXECUTE FUNCTION assert_rules_frozen();

-- -----------------------------------------------------------------------------
-- 6. Database roles (least privilege)
-- -----------------------------------------------------------------------------
-- app_migrator : owns schema, runs migrations (CI/CD job only)
-- app_runtime  : DML on application tables; NO UPDATE/DELETE on ledger_*, audit_logs
-- app_readonly : SELECT on replica for reporting
-- REVOKE UPDATE, DELETE ON ledger_entries, ledger_transactions, audit_logs FROM app_runtime;
