-- Proxy members, referrals and credits, Telegram links, savings certificates, goal Ekubs,
-- Afaan Oromo, and the platform fee rates frozen into an Ekub's rules.

-- CreateEnum
CREATE TYPE "ProxyStatus" AS ENUM ('PENDING_CONSENT', 'ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('JOINED', 'QUALIFIED');

-- AlterEnum
ALTER TYPE "FilePurpose" ADD VALUE 'CERTIFICATE';

-- AlterEnum
ALTER TYPE "Locale" ADD VALUE 'om';

-- AlterEnum
ALTER TYPE "NotificationChannel" ADD VALUE 'TELEGRAM';

-- AlterTable
ALTER TABLE "ekub_groups" ADD COLUMN     "goal_amount" BIGINT,
ADD COLUMN     "goal_name" VARCHAR(120);

-- AlterTable
ALTER TABLE "ekub_rules" ADD COLUMN     "platform_fees" JSONB;

-- CreateTable
CREATE TABLE "proxy_relationships" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "member_user_id" UUID NOT NULL,
    "proxy_user_id" UUID NOT NULL,
    "relationship" VARCHAR(40) NOT NULL,
    "status" "ProxyStatus" NOT NULL DEFAULT 'PENDING_CONSENT',
    "consented_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "revoked_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "proxy_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referrals" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "referrer_user_id" UUID NOT NULL,
    "referred_user_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'JOINED',
    "qualified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_credits" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "remaining" BIGINT NOT NULL,
    "reason" VARCHAR(200) NOT NULL,
    "milestone" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "referral_credits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "telegram_links" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "chat_id" VARCHAR(40) NOT NULL,
    "username" VARCHAR(64),
    "linked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "telegram_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "savings_certificates" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "number" VARCHAR(30) NOT NULL,
    "user_id" UUID NOT NULL,
    "snapshot" JSONB NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "file_id" UUID,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "savings_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "proxy_relationships_proxy_user_id_status_idx" ON "proxy_relationships"("proxy_user_id", "status");

-- CreateIndex
CREATE INDEX "proxy_relationships_member_user_id_status_idx" ON "proxy_relationships"("member_user_id", "status");

-- CreateIndex
CREATE INDEX "referrals_referrer_user_id_status_idx" ON "referrals"("referrer_user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "referrals_referred_user_id_group_id_key" ON "referrals"("referred_user_id", "group_id");

-- CreateIndex
CREATE INDEX "referral_credits_user_id_idx" ON "referral_credits"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "referral_credits_user_id_milestone_key" ON "referral_credits"("user_id", "milestone");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_links_user_id_key" ON "telegram_links"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_links_chat_id_key" ON "telegram_links"("chat_id");

-- CreateIndex
CREATE UNIQUE INDEX "savings_certificates_number_key" ON "savings_certificates"("number");

-- CreateIndex
CREATE UNIQUE INDEX "savings_certificates_file_id_key" ON "savings_certificates"("file_id");

-- CreateIndex
CREATE INDEX "savings_certificates_user_id_issued_at_idx" ON "savings_certificates"("user_id", "issued_at");


-- ---------------------------------------------------------------- hand-written constraints

-- One live proxy per member; nobody manages themselves.
CREATE UNIQUE INDEX uq_proxy_live_member ON proxy_relationships (member_user_id)
  WHERE status IN ('PENDING_CONSENT', 'ACTIVE');
ALTER TABLE proxy_relationships ADD CONSTRAINT chk_proxy_distinct CHECK (member_user_id <> proxy_user_id);

ALTER TABLE referrals ADD CONSTRAINT chk_referral_distinct CHECK (referrer_user_id <> referred_user_id);
ALTER TABLE referral_credits ADD CONSTRAINT chk_referral_credit
  CHECK (amount > 0 AND remaining >= 0 AND remaining <= amount);

ALTER TABLE ekub_groups ADD CONSTRAINT chk_goal
  CHECK ((goal_name IS NULL AND goal_amount IS NULL) OR (goal_name IS NOT NULL AND goal_amount > 0));

-- A certificate states what it stated when issued: only the PDF link and a revocation may be set.
CREATE OR REPLACE FUNCTION certificate_attach_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'savings_certificates rows cannot be deleted';
  END IF;
  IF NEW.id <> OLD.id OR NEW.number <> OLD.number OR NEW.user_id <> OLD.user_id
     OR NEW.snapshot::text <> OLD.snapshot::text OR NEW.sha256 <> OLD.sha256 OR NEW.issued_at <> OLD.issued_at
     OR (OLD.file_id IS NOT NULL AND NEW.file_id IS DISTINCT FROM OLD.file_id)
     OR (OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at) THEN
    RAISE EXCEPTION 'savings_certificates rows are immutable once issued';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_savings_certificates_immutable
  BEFORE UPDATE OR DELETE ON savings_certificates FOR EACH ROW EXECUTE FUNCTION certificate_attach_only();
