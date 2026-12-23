-- =============================================================================
-- Manual payments, company-collected Ekubs and the transparent draw
-- =============================================================================

ALTER TYPE "ContributionCollector" ADD VALUE IF NOT EXISTS 'COMPANY';
ALTER TYPE "PayoutAllocationMethod" ADD VALUE IF NOT EXISTS 'RANDOM_DRAW';
ALTER TYPE "AttesterRole" ADD VALUE IF NOT EXISTS 'PLATFORM';

-- The account members of an organizer-collected Ekub transfer to (part of the agreed rules).
ALTER TABLE "ekub_rules" ADD COLUMN "pay_to" JSONB;

-- Which wallet or bank a recorded transfer used, and its transaction ID in comparable form.
ALTER TABLE "contributions" ADD COLUMN "provider_code" VARCHAR(50);
ALTER TABLE "contributions" ADD COLUMN "reference_key" VARCHAR(200);

-- A transaction ID can back one payment only, unless that payment was rejected or reversed.
CREATE UNIQUE INDEX uq_contribution_reference ON contributions (reference_key)
  WHERE reference_key IS NOT NULL AND status IN ('PENDING_ATTESTATION', 'CONFIRMED');

CREATE TABLE "payout_draws" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "seed" CHAR(64) NOT NULL,
    "participants" JSONB NOT NULL,
    "result" JSONB NOT NULL,
    "positions" JSONB NOT NULL,
    "drawn_by_id" UUID NOT NULL,
    "drawn_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payout_draws_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "payout_draws_group_id_drawn_at_idx" ON "payout_draws"("group_id", "drawn_at");
ALTER TABLE "payout_draws" ADD CONSTRAINT "payout_draws_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Draws are a record: never changed or removed.
CREATE TRIGGER trg_payout_draws_immutable
  BEFORE UPDATE OR DELETE ON payout_draws FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
