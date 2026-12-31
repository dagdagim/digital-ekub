-- Organizers who run Ekubs through the company account accept the platform's terms, with the
-- commission rate in them, before they create one (and again whenever the rate or text changes).

CREATE TABLE "organizer_agreement_acceptances" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "fee_schedule_id" UUID,
    "basis_points" INTEGER NOT NULL,
    "text_hash" CHAR(64) NOT NULL,
    "locale" VARCHAR(8) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6) NOT NULL,
    "user_agent" VARCHAR(300),
    "ip_hash" CHAR(64),

    CONSTRAINT "organizer_agreement_acceptances_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "organizer_agreement_acceptances_basis_points_check" CHECK ("basis_points" BETWEEN 0 AND 10000)
);

CREATE UNIQUE INDEX "organizer_agreement_acceptances_user_id_text_hash_key" ON "organizer_agreement_acceptances"("user_id", "text_hash");
CREATE INDEX "organizer_agreement_acceptances_user_id_accepted_at_idx" ON "organizer_agreement_acceptances"("user_id", "accepted_at");

ALTER TABLE "organizer_agreement_acceptances" ADD CONSTRAINT "organizer_agreement_acceptances_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "organizer_agreement_acceptances" ADD CONSTRAINT "organizer_agreement_acceptances_fee_schedule_id_fkey" FOREIGN KEY ("fee_schedule_id") REFERENCES "fee_schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
