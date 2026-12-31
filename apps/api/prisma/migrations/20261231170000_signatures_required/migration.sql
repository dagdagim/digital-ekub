-- Signing the Ekub agreement is required (user's decision, 2026-12-31): the signed copy is the record
-- relied on if something goes wrong. The setting now defaults to on; a stored "off" is switched on.
UPDATE "system_config"
   SET "value" = 'true'::jsonb, "version" = "version" + 1, "updated_at" = now()
 WHERE "key" = 'agreements.signature_required' AND "value" <> 'true'::jsonb;

-- The signer's approved identity document, shown on the signed copy: its type and its number with
-- all but the last four characters hidden (the full number stays only in the ID check, encrypted).
ALTER TABLE "agreement_signatures"
  ADD COLUMN "id_document_type" VARCHAR(30),
  ADD COLUMN "id_number_masked" VARCHAR(40);
