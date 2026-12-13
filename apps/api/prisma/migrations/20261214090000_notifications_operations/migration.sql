-- =============================================================================
-- Phase 5 — notifications and operations (docs/12, docs/14, docs/16)
-- =============================================================================

-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "DeadLetterStatus" AS ENUM ('OPEN', 'REPLAYED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "ReportScope" AS ENUM ('ADMIN', 'ORGANIZER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('QUEUED', 'RUNNING', 'READY', 'FAILED', 'EXPIRED');

-- AlterTable
ALTER TABLE "disputes" ADD COLUMN     "respondent_id" UUID;

-- CreateTable
CREATE TABLE "operational_alerts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "kind" VARCHAR(64) NOT NULL,
    "severity" "RiskSeverity" NOT NULL,
    "status" "AlertStatus" NOT NULL DEFAULT 'OPEN',
    "source" VARCHAR(64) NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "details" JSONB NOT NULL,
    "dedupe_key" VARCHAR(200) NOT NULL,
    "occurrences" INTEGER NOT NULL DEFAULT 1,
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notified_at" TIMESTAMPTZ(6),
    "acknowledged_by_id" UUID,
    "acknowledged_at" TIMESTAMPTZ(6),
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "operational_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dead_letter_jobs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "queue" VARCHAR(64) NOT NULL,
    "job_name" VARCHAR(100) NOT NULL,
    "job_id" VARCHAR(200) NOT NULL,
    "payload" JSONB,
    "failed_reason" VARCHAR(1000) NOT NULL,
    "attempts_made" INTEGER NOT NULL,
    "financial" BOOLEAN NOT NULL DEFAULT false,
    "status" "DeadLetterStatus" NOT NULL DEFAULT 'OPEN',
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "note" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dead_letter_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_jobs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "requested_by_id" UUID NOT NULL,
    "scope" "ReportScope" NOT NULL,
    "group_id" UUID,
    "type" VARCHAR(64) NOT NULL,
    "format" VARCHAR(8) NOT NULL,
    "params" JSONB NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'QUEUED',
    "file_id" UUID,
    "row_count" INTEGER,
    "error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),

    CONSTRAINT "report_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "operational_alerts_status_severity_last_seen_at_idx" ON "operational_alerts"("status", "severity", "last_seen_at");

-- CreateIndex
CREATE INDEX "dead_letter_jobs_status_financial_created_at_idx" ON "dead_letter_jobs"("status", "financial", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "dead_letter_jobs_queue_job_id_key" ON "dead_letter_jobs"("queue", "job_id");

-- CreateIndex
CREATE INDEX "report_jobs_requested_by_id_created_at_idx" ON "report_jobs"("requested_by_id", "created_at");

-- CreateIndex
CREATE INDEX "report_jobs_status_created_at_idx" ON "report_jobs"("status", "created_at");

-- CreateIndex
CREATE INDEX "disputes_respondent_id_status_idx" ON "disputes"("respondent_id", "status");

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_respondent_id_fkey" FOREIGN KEY ("respondent_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_jobs" ADD CONSTRAINT "report_jobs_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_jobs" ADD CONSTRAINT "report_jobs_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "file_objects"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- -----------------------------------------------------------------------------
-- Hand-written constraints
-- -----------------------------------------------------------------------------

-- One live alert per dedupe key; a resolved alert may fire again later.
CREATE UNIQUE INDEX uq_operational_alert_live ON operational_alerts (dedupe_key)
  WHERE status <> 'RESOLVED';

ALTER TABLE operational_alerts
  ADD CONSTRAINT ck_alert_occurrences CHECK (occurrences >= 1),
  ADD CONSTRAINT ck_alert_ack CHECK ((acknowledged_at IS NULL) = (acknowledged_by_id IS NULL));

ALTER TABLE dead_letter_jobs
  ADD CONSTRAINT ck_dlq_decided CHECK ((status = 'OPEN') = (decided_at IS NULL));

ALTER TABLE report_jobs
  ADD CONSTRAINT ck_report_format CHECK (format IN ('CSV')),
  ADD CONSTRAINT ck_report_ready CHECK (status <> 'READY' OR file_id IS NOT NULL),
  ADD CONSTRAINT ck_report_org_group CHECK (scope <> 'ORGANIZER' OR group_id IS NOT NULL);

-- A customer has at most one open dispute about the same object (409 DUPLICATE_OPEN_DISPUTE).
CREATE UNIQUE INDEX uq_dispute_open_per_object ON disputes (
  raised_by_id,
  COALESCE(payout_id, contribution_id, payment_transaction_id, round_id, group_id)
) WHERE status IN ('OPEN', 'ASSIGNED', 'AWAITING_INFO', 'UNDER_REVIEW', 'ESCALATED')
    AND COALESCE(payout_id, contribution_id, payment_transaction_id, round_id, group_id) IS NOT NULL;

-- The respondent is never the raiser.
ALTER TABLE disputes
  ADD CONSTRAINT ck_dispute_respondent CHECK (respondent_id IS NULL OR respondent_id <> raised_by_id);

-- Unread in-app inbox, newest first.
CREATE INDEX IF NOT EXISTS ix_notifications_inbox ON notifications (user_id, created_at DESC)
  WHERE channel = 'IN_APP';

-- Due deliveries for the dispatch sweep.
CREATE INDEX IF NOT EXISTS ix_notifications_due ON notifications (scheduled_for)
  WHERE status = 'PENDING' AND channel <> 'IN_APP';

-- Open disputes past their SLA.
CREATE INDEX IF NOT EXISTS ix_disputes_sla ON disputes (sla_due_at)
  WHERE status IN ('OPEN', 'ASSIGNED', 'AWAITING_INFO', 'UNDER_REVIEW', 'ESCALATED');

-- Runtime role (LED-05): new tables are covered by the default privileges set in Phase 4; repeat
-- the grant explicitly in case the schema owner differs.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ekub_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON operational_alerts, dead_letter_jobs, report_jobs TO ekub_runtime;
  END IF;
END $$;
