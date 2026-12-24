-- The signer's verified face photo (the selfie of their approved ID check, from the live face
-- check when they did one), chosen when they sign and shown on the signed copy.
ALTER TABLE "agreement_signatures" ADD COLUMN "face_file_id" UUID;
