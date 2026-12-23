-- Turn swaps, company accounts and manual payments, featured listings, KYC phone handoff,
-- agreement signatures, guarantee fund and revenue fee kinds.

-- CreateEnum
CREATE TYPE "CompanyAccountStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'DISABLED');

-- CreateEnum
CREATE TYPE "ManualPaymentPurpose" AS ENUM ('SUBSCRIPTION_INVOICE', 'FEATURED_LISTING');

-- CreateEnum
CREATE TYPE "ManualPaymentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PositionSwapStatus" AS ENUM ('AWAITING_MEMBER', 'AWAITING_APPROVAL', 'APPROVED', 'DECLINED', 'REJECTED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "FeaturedListingStatus" AS ENUM ('AWAITING_PAYMENT', 'ACTIVE', 'EXPIRED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "KycHandoffStatus" AS ENUM ('WAITING', 'CONNECTED', 'COMPLETED', 'EXPIRED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "ApprovalRequestType" ADD VALUE 'COMPANY_ACCOUNT_ACTIVATION';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DocumentType" ADD VALUE 'SELFIE_LEFT';
ALTER TYPE "DocumentType" ADD VALUE 'SELFIE_RIGHT';
ALTER TYPE "DocumentType" ADD VALUE 'ID_BACK';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "FeeKind" ADD VALUE 'LATE_FEE_SHARE';
ALTER TYPE "FeeKind" ADD VALUE 'GUARANTEE_FUND';
ALTER TYPE "FeeKind" ADD VALUE 'FEATURED_LISTING';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "FilePurpose" ADD VALUE 'SIGNATURE';
ALTER TYPE "FilePurpose" ADD VALUE 'SIGNED_AGREEMENT';

-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'SIGN_AGREEMENT';

-- AlterTable
ALTER TABLE "contributions" ADD COLUMN     "evidence_sha256" CHAR(64),
ADD COLUMN     "rejection_reason" VARCHAR(500),
ADD COLUMN     "risk_flags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "ekub_groups" ADD COLUMN     "featured_until" TIMESTAMPTZ(6),
ADD COLUMN     "managed_by_platform" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "company_accounts" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "provider_code" VARCHAR(50) NOT NULL,
    "account_identifier_enc" BYTEA NOT NULL,
    "account_identifier_hash" CHAR(64) NOT NULL,
    "account_identifier_masked" VARCHAR(30) NOT NULL,
    "account_holder_name" VARCHAR(200) NOT NULL,
    "status" "CompanyAccountStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "approval_request_id" UUID,
    "created_by_id" UUID NOT NULL,
    "activated_at" TIMESTAMPTZ(6),
    "disabled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "company_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_payments" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "purpose" "ManualPaymentPurpose" NOT NULL,
    "target_id" UUID NOT NULL,
    "payer_user_id" UUID NOT NULL,
    "company_account_id" UUID NOT NULL,
    "provider_code" VARCHAR(50) NOT NULL,
    "amount" BIGINT NOT NULL,
    "external_reference" VARCHAR(200),
    "reference_key" VARCHAR(200),
    "evidence_file_id" UUID,
    "evidence_sha256" CHAR(64),
    "risk_flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "ManualPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" VARCHAR(500),
    "reviewed_by_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "paid_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "manual_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "position_swaps" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "requester_membership_id" UUID NOT NULL,
    "counterpart_membership_id" UUID NOT NULL,
    "requester_position" INTEGER NOT NULL,
    "counterpart_position" INTEGER NOT NULL,
    "status" "PositionSwapStatus" NOT NULL DEFAULT 'AWAITING_MEMBER',
    "note" VARCHAR(500),
    "counterpart_decided_at" TIMESTAMPTZ(6),
    "decider_id" UUID,
    "decider_type" "ActorType",
    "decision_note" VARCHAR(500),
    "decided_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "position_swaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "featured_listings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "days" INTEGER NOT NULL,
    "amount" BIGINT NOT NULL,
    "fee_schedule_id" UUID NOT NULL,
    "status" "FeaturedListingStatus" NOT NULL DEFAULT 'AWAITING_PAYMENT',
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "featured_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kyc_handoffs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "device_key_hash" CHAR(64),
    "status" "KycHandoffStatus" NOT NULL DEFAULT 'WAITING',
    "files" JSONB NOT NULL DEFAULT '{}',
    "device_info" VARCHAR(300),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "connected_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "kyc_handoffs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agreement_signatures" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "rule_version_id" UUID NOT NULL,
    "agreement_hash" CHAR(64) NOT NULL,
    "signature_file_id" UUID NOT NULL,
    "signer_name" VARCHAR(200) NOT NULL,
    "otp_verified_at" TIMESTAMPTZ(6) NOT NULL,
    "signed_at" TIMESTAMPTZ(6) NOT NULL,
    "device_id" VARCHAR(100),
    "user_agent" VARCHAR(300),
    "ip_hash" CHAR(64),
    "provider" VARCHAR(50) NOT NULL DEFAULT 'INTERNAL',
    "provider_reference" VARCHAR(200),
    "document_file_id" UUID,
    "document_sha256" CHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agreement_signatures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "company_accounts_approval_request_id_key" ON "company_accounts"("approval_request_id");

-- CreateIndex
CREATE INDEX "company_accounts_status_idx" ON "company_accounts"("status");

-- CreateIndex
CREATE INDEX "manual_payments_status_created_at_idx" ON "manual_payments"("status", "created_at");

-- CreateIndex
CREATE INDEX "manual_payments_purpose_target_id_idx" ON "manual_payments"("purpose", "target_id");

-- CreateIndex
CREATE INDEX "position_swaps_group_id_status_idx" ON "position_swaps"("group_id", "status");

-- CreateIndex
CREATE INDEX "featured_listings_group_id_status_idx" ON "featured_listings"("group_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "kyc_handoffs_token_hash_key" ON "kyc_handoffs"("token_hash");

-- CreateIndex
CREATE INDEX "kyc_handoffs_user_id_status_idx" ON "kyc_handoffs"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "agreement_signatures_signature_file_id_key" ON "agreement_signatures"("signature_file_id");

-- CreateIndex
CREATE UNIQUE INDEX "agreement_signatures_document_file_id_key" ON "agreement_signatures"("document_file_id");

-- CreateIndex
CREATE INDEX "agreement_signatures_group_id_idx" ON "agreement_signatures"("group_id");

-- CreateIndex
CREATE UNIQUE INDEX "agreement_signatures_membership_id_agreement_hash_key" ON "agreement_signatures"("membership_id", "agreement_hash");

-- AddForeignKey
ALTER TABLE "manual_payments" ADD CONSTRAINT "manual_payments_company_account_id_fkey" FOREIGN KEY ("company_account_id") REFERENCES "company_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "position_swaps" ADD CONSTRAINT "position_swaps_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "featured_listings" ADD CONSTRAINT "featured_listings_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agreement_signatures" ADD CONSTRAINT "agreement_signatures_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------- hand-written constraints

-- A screenshot can back one live payment only (rejected ones free it again).
CREATE UNIQUE INDEX uq_contribution_evidence ON contributions (evidence_sha256)
  WHERE evidence_sha256 IS NOT NULL AND status IN ('PENDING_ATTESTATION', 'CONFIRMED');
CREATE UNIQUE INDEX uq_manual_payment_reference ON manual_payments (reference_key)
  WHERE reference_key IS NOT NULL AND status IN ('PENDING', 'APPROVED');
CREATE UNIQUE INDEX uq_manual_payment_evidence ON manual_payments (evidence_sha256)
  WHERE evidence_sha256 IS NOT NULL AND status IN ('PENDING', 'APPROVED');

-- One open swap per member at a time, on either side.
CREATE UNIQUE INDEX uq_swap_open_requester ON position_swaps (requester_membership_id)
  WHERE status IN ('AWAITING_MEMBER', 'AWAITING_APPROVAL');
CREATE UNIQUE INDEX uq_swap_open_counterpart ON position_swaps (counterpart_membership_id)
  WHERE status IN ('AWAITING_MEMBER', 'AWAITING_APPROVAL');
ALTER TABLE position_swaps ADD CONSTRAINT chk_swap_distinct
  CHECK (requester_membership_id <> counterpart_membership_id AND requester_position > counterpart_position);

-- One live featured listing per Ekub; a positive length and price.
CREATE UNIQUE INDEX uq_featured_live ON featured_listings (group_id)
  WHERE status IN ('AWAITING_PAYMENT', 'ACTIVE');
ALTER TABLE featured_listings ADD CONSTRAINT chk_featured_days CHECK (days BETWEEN 1 AND 90 AND amount > 0);

-- The same company account cannot be live twice.
CREATE UNIQUE INDEX uq_company_account_live ON company_accounts (account_identifier_hash)
  WHERE status IN ('PENDING_APPROVAL', 'ACTIVE');

ALTER TABLE manual_payments ADD CONSTRAINT chk_manual_payment_amount CHECK (amount > 0);

-- Signatures are evidence: never changed or removed (the PDF is attached once, below).
CREATE OR REPLACE FUNCTION signature_attach_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'agreement_signatures rows cannot be deleted';
  END IF;
  IF OLD.document_file_id IS NOT NULL
     OR NEW.id <> OLD.id OR NEW.group_id <> OLD.group_id OR NEW.membership_id <> OLD.membership_id
     OR NEW.user_id <> OLD.user_id OR NEW.agreement_hash <> OLD.agreement_hash
     OR NEW.signature_file_id <> OLD.signature_file_id OR NEW.signed_at <> OLD.signed_at
     OR NEW.otp_verified_at <> OLD.otp_verified_at OR NEW.signer_name <> OLD.signer_name THEN
    RAISE EXCEPTION 'agreement_signatures rows are immutable once signed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_agreement_signatures_immutable
  BEFORE UPDATE OR DELETE ON agreement_signatures FOR EACH ROW EXECUTE FUNCTION signature_attach_only();
