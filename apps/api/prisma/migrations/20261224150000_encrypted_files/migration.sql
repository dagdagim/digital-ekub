-- ID photos and face scans are encrypted by the API (AES-256-GCM) before they reach object
-- storage. Files stored before this change stay readable as they are.
ALTER TABLE "file_objects" ADD COLUMN "encrypted" BOOLEAN NOT NULL DEFAULT false;
