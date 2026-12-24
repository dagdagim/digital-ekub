-- Live face check for the full ID check: the API picks the moves at random for each attempt;
-- the phone follows the face live and keeps one frame per move, which the verification carries.
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'LIVENESS_FRAME';

ALTER TABLE "verification_documents" ADD COLUMN "liveness_move" VARCHAR(20);

CREATE TABLE "liveness_checks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "moves" VARCHAR(20)[],
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "verification_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "liveness_checks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "liveness_checks_verification_id_key" ON "liveness_checks"("verification_id");
CREATE INDEX "liveness_checks_user_id_created_at_idx" ON "liveness_checks"("user_id", "created_at");
