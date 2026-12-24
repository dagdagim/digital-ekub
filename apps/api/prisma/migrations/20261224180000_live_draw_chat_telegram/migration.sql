-- Live draws (announced ahead, seed committed by its SHA-256, watched by every member), the
-- Ekub group chat, and what the Telegram bot needs: one-time link codes and a conversation state.

ALTER TABLE "payout_draws" ADD COLUMN "commitment" CHAR(64);
ALTER TABLE "payout_draws" ADD COLUMN "committed_at" TIMESTAMPTZ(6);

CREATE TABLE "live_draws" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "commitment" CHAR(64) NOT NULL,
    "seed_sealed" BYTEA NOT NULL,
    "participants" JSONB NOT NULL,
    "status" VARCHAR(12) NOT NULL DEFAULT 'SCHEDULED',
    "reason" VARCHAR(40),
    "draw_id" UUID,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(6),

    CONSTRAINT "live_draws_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "live_draws_draw_id_key" ON "live_draws"("draw_id");
CREATE INDEX "live_draws_group_id_created_at_idx" ON "live_draws"("group_id", "created_at");
CREATE INDEX "live_draws_status_starts_at_idx" ON "live_draws"("status", "starts_at");
-- One announced draw at a time per Ekub.
CREATE UNIQUE INDEX "live_draws_one_scheduled" ON "live_draws"("group_id") WHERE "status" = 'SCHEDULED';

ALTER TABLE "live_draws" ADD CONSTRAINT "live_draws_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "chat_messages" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "group_id" UUID NOT NULL,
    "membership_id" UUID,
    "kind" VARCHAR(8) NOT NULL,
    "body" VARCHAR(1000),
    "event" JSONB,
    "client_id" UUID,
    "dedupe_key" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chat_messages_kind_check" CHECK ("kind" IN ('TEXT', 'EVENT')),
    CONSTRAINT "chat_messages_shape_check" CHECK (
        ("kind" = 'TEXT' AND "membership_id" IS NOT NULL AND "event" IS NULL) OR
        ("kind" = 'EVENT' AND "membership_id" IS NULL AND "event" IS NOT NULL))
);

CREATE UNIQUE INDEX "chat_messages_membership_id_client_id_key" ON "chat_messages"("membership_id", "client_id");
CREATE UNIQUE INDEX "chat_messages_group_id_dedupe_key_key" ON "chat_messages"("group_id", "dedupe_key");
CREATE INDEX "chat_messages_group_id_id_idx" ON "chat_messages"("group_id", "id");

ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "ekub_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "chat_reads" (
    "membership_id" UUID NOT NULL,
    "last_read_id" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "chat_reads_pkey" PRIMARY KEY ("membership_id")
);

ALTER TABLE "chat_reads" ADD CONSTRAINT "chat_reads_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "telegram_links" ADD COLUMN "state" JSONB;

CREATE TABLE "telegram_link_codes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "code_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_link_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "telegram_link_codes_code_hash_key" ON "telegram_link_codes"("code_hash");
CREATE INDEX "telegram_link_codes_user_id_created_at_idx" ON "telegram_link_codes"("user_id", "created_at");
