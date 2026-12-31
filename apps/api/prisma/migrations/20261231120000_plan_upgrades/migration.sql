-- An organizer can move to a bigger plan before the current one ends: the new subscription names
-- the one it replaces, which ends the moment the new one is paid.

ALTER TABLE "subscriptions" ADD COLUMN "replaces_id" UUID;

ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_replaces_id_fkey" FOREIGN KEY ("replaces_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
