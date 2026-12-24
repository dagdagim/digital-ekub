-- One-time invitation links for new staff members, and the permission to invite staff and
-- approve staff sign-ups.

CREATE TABLE "staff_invitations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "email" VARCHAR(254) NOT NULL,
    "role_key" VARCHAR(64) NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "used_by_id" UUID,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "staff_invitations_token_hash_key" ON "staff_invitations"("token_hash");
CREATE INDEX "staff_invitations_email_idx" ON "staff_invitations"("email");
CREATE INDEX "staff_invitations_created_at_idx" ON "staff_invitations"("created_at");

ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The seed keeps permissions in step with the catalog, but deploys do not run it: add the new
-- permission and give it to SUPER_ADMIN here as well (both idempotent).
INSERT INTO "permissions" ("key", "description", "requires_step_up", "requires_dual_control")
VALUES ('staff:manage', 'Invite staff and approve staff sign-ups (working roles only)', true, false)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r, "permissions" p
WHERE r."key" = 'SUPER_ADMIN' AND p."key" = 'staff:manage'
ON CONFLICT DO NOTHING;
