-- Goal Ekub: public listings show what members save for (goal name and per-member target).
DROP MATERIALIZED VIEW ekub_discovery_view;

CREATE MATERIALIZED VIEW ekub_discovery_view AS
SELECT g.id,
       g.reference_code,
       g.name,
       g.description,
       g.created_at,
       g.goal_name,
       g.goal_amount,
       r.contribution_amount,
       r.currency,
       r.frequency,
       r.max_members,
       r.number_of_rounds,
       GREATEST(r.max_members - g.member_count, 0) AS available_slots,
       r.start_date,
       r.min_kyc_level::text AS min_kyc_level,
       g.verification_status::text AS verification_status,
       COALESCE(p.display_name, p.given_name || ' ' || left(p.father_name, 1) || '.', 'Organizer') AS organizer_display_name,
       (u.kyc_level = 'L2_VERIFIED') AS organizer_verified,
       (SELECT count(*)::int
          FROM memberships m
          JOIN ekub_groups g2 ON g2.id = m.group_id
         WHERE m.user_id = g.organizer_id
           AND m.role = 'ORGANIZER'
           AND g2.status IN ('COMPLETED', 'CLOSED')) AS organizer_groups_completed
  FROM ekub_groups g
  JOIN ekub_rules r ON r.id = g.current_rule_version_id
  JOIN users u ON u.id = g.organizer_id
  LEFT JOIN user_profiles p ON p.user_id = g.organizer_id
 WHERE g.visibility = 'PUBLIC'
   AND g.status = 'RECRUITING'
   AND g.verification_status = 'VERIFIED';

-- Required for REFRESH MATERIALIZED VIEW CONCURRENTLY.
CREATE UNIQUE INDEX uq_discovery_view_id ON ekub_discovery_view (id);
CREATE INDEX ix_discovery_view_start ON ekub_discovery_view (start_date, id);

-- A member's own goal for their place in an Ekub (overrides the group's goal for their progress).
ALTER TABLE "memberships" ADD COLUMN "goal_amount" BIGINT,
ADD COLUMN "goal_name" VARCHAR(120);

ALTER TABLE memberships ADD CONSTRAINT chk_membership_goal
  CHECK ((goal_name IS NULL AND goal_amount IS NULL) OR (goal_name IS NOT NULL AND goal_amount > 0));
