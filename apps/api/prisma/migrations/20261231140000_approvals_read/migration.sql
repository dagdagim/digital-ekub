-- Every staff member sees second approvals: the ones they may decide and the ones they asked for.
-- The seed keeps permissions in step with the catalog, but deploys do not run it: add the
-- permission and give it to the staff roles here as well (both idempotent).
INSERT INTO "permissions" ("key", "description", "requires_step_up", "requires_dual_control")
VALUES ('approvals:read', 'See second approvals: the ones you may decide and the ones you asked for', false, false)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r, "permissions" p
WHERE r."key" IN ('SUPPORT_AGENT', 'COMPLIANCE_OFFICER', 'FINANCE_OPERATOR', 'FINANCE_APPROVER', 'AUDITOR', 'SUPER_ADMIN')
  AND p."key" = 'approvals:read'
ON CONFLICT DO NOTHING;
