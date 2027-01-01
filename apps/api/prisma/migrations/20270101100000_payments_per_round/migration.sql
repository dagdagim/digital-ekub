-- Payments per round: members may pay several times before one pot goes out
-- (e.g. weekly payments, a payout every 4 weeks). Add-only: existing rows keep
-- one payment per round (defaults of 1), nothing is dropped except the old
-- unique index, which the wider one below replaces.

ALTER TABLE "ekub_rules" ADD COLUMN "payments_per_round" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ekub_rules" ADD CONSTRAINT chk_rules_payments_per_round
  CHECK (payments_per_round BETWEEN 1 AND 12);

ALTER TABLE "contribution_obligations" ADD COLUMN "installment_number" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "contribution_obligations" ADD COLUMN "opens_at" TIMESTAMPTZ(6);
ALTER TABLE "contribution_obligations" ADD CONSTRAINT chk_obl_installment
  CHECK (installment_number >= 1);

-- The new key is created first, so a member's payment is never unguarded.
CREATE UNIQUE INDEX "uq_obligation_installment"
  ON "contribution_obligations"("round_id", "membership_id", "installment_number");
DROP INDEX "contribution_obligations_round_id_membership_id_key";

CREATE INDEX "contribution_obligations_status_opens_at_idx"
  ON "contribution_obligations"("status", "opens_at");

-- Discover lists how many payments make a round and whether Digital Ekub runs the Ekub.
-- A materialized view holds no data of its own: it is rebuilt from the tables.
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
           AND g2.status IN ('COMPLETED', 'CLOSED')) AS organizer_groups_completed,
       r.payments_per_round,
       g.managed_by_platform
  FROM ekub_groups g
  JOIN ekub_rules r ON r.id = g.current_rule_version_id
  JOIN users u ON u.id = g.organizer_id
  LEFT JOIN user_profiles p ON p.user_id = g.organizer_id
 WHERE g.visibility = 'PUBLIC'
   AND g.status = 'RECRUITING'
   AND g.verification_status = 'VERIFIED';

CREATE UNIQUE INDEX uq_discovery_view_id ON ekub_discovery_view (id);
CREATE INDEX ix_discovery_view_start ON ekub_discovery_view (start_date, id);
