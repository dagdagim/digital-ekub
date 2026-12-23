-- Company-managed payouts: the transfer staff made outside the app.
ALTER TABLE "payouts" ADD COLUMN "provider_code" VARCHAR(50),
ADD COLUMN "external_reference" VARCHAR(200),
ADD COLUMN "evidence_file_id" UUID,
ADD COLUMN "sent_by_id" UUID;
