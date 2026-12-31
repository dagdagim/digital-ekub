-- Why a refused upload was refused, so the customer is told what to send instead.
ALTER TABLE "file_objects" ADD COLUMN "reject_reason" VARCHAR(32);
