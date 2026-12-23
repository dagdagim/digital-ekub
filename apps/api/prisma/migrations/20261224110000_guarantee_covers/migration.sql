-- Guarantee fund covers: the fund pays a missed contribution of a company-managed Ekub.
CREATE TYPE "GuaranteeCoverStatus" AS ENUM ('PENDING_APPROVAL', 'EXECUTED', 'REJECTED');

CREATE TABLE "guarantee_covers" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "obligation_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "round_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "GuaranteeCoverStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "reason" VARCHAR(1000) NOT NULL,
    "approval_request_id" UUID,
    "requested_by_id" UUID NOT NULL,
    "ledger_transaction_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "guarantee_covers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT chk_guarantee_cover_amount CHECK (amount > 0)
);

CREATE UNIQUE INDEX "guarantee_covers_approval_request_id_key" ON "guarantee_covers"("approval_request_id");
CREATE INDEX "guarantee_covers_round_id_status_idx" ON "guarantee_covers"("round_id", "status");
CREATE INDEX "guarantee_covers_status_created_at_idx" ON "guarantee_covers"("status", "created_at");
-- One live cover per missed contribution.
CREATE UNIQUE INDEX uq_guarantee_cover_live ON "guarantee_covers"("obligation_id")
  WHERE status IN ('PENDING_APPROVAL', 'EXECUTED');
