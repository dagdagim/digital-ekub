-- A commission rate can be set per plan: organizers on that plan pay it for Ekubs paid through
-- the Digital Ekub account. Empty: organizers without a plan, or whose plan has no rate of its own.

ALTER TABLE "fee_schedules" ADD COLUMN "plan_code" VARCHAR(64);

CREATE INDEX "fee_schedules_kind_plan_code_status_idx" ON "fee_schedules"("kind", "plan_code", "status");
