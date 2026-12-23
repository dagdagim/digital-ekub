import { Prisma } from '@prisma/client';
import { CONFIG_KEYS } from '../../modules/administration/domain/config-registry';
import type { PrismaService, Tx } from '../persistence/prisma.service';

export type TrustLevel = 'NEW' | 'EXCELLENT' | 'GOOD' | 'FAIR' | 'LOW';

export interface Trust {
  /** 0–100, or null before the first contribution has come due. */
  score: number | null;
  level: TrustLevel;
  onTime: number;
  late: number;
  missed: number;
  /** Shows the "Trusted payer" badge: the trust levels that earn it are set by an admin. */
  trustedPayer: boolean;
}

/**
 * The trust score: on-time contributions count fully, late ones (paid after the grace period, or
 * overdue now) half, missed ones (defaulted, or paid by the guarantee fund) nothing. It is a plain share, so anyone can follow
 * it: 9 on time and 1 late give 95.
 */
export function trustOf(
  onTime: number,
  late: number,
  missed: number,
  badgeLevels: readonly TrustLevel[] = ['EXCELLENT'],
): Trust {
  const total = onTime + late + missed;
  if (total === 0) return { score: null, level: 'NEW', onTime, late, missed, trustedPayer: false };
  const score = Math.round((onTime * 100 + late * 50) / total);
  const level: TrustLevel = score >= 90 ? 'EXCELLENT' : score >= 75 ? 'GOOD' : score >= 50 ? 'FAIR' : 'LOW';
  return { score, level, onTime, late, missed, trustedPayer: badgeLevels.includes(level) };
}

/** The trust levels that earn the "Trusted payer" badge (admin setting `rewards.trusted_payer`). */
export async function badgeLevels(db: PrismaService | Tx): Promise<TrustLevel[]> {
  const def = CONFIG_KEYS['rewards.trusted_payer'];
  const row = await db.systemConfig.findUnique({ where: { key: 'rewards.trusted_payer' } });
  const parsed = row ? def.schema.safeParse(row.value) : null;
  return [...(parsed?.success ? parsed.data : def.defaultValue).badgeLevels];
}

/** Trust of each user, from every contribution that has come due in any of their Ekubs. */
export async function trustForUsers(db: PrismaService | Tx, userIds: string[]): Promise<Map<string, Trust>> {
  const out = new Map<string, Trust>();
  if (!userIds.length) return out;
  const rows = await db.$queryRaw<Array<{ user_id: string; on_time: bigint; late: bigint; missed: bigint }>>(
    Prisma.sql`
      SELECT m.user_id,
             count(*) FILTER (WHERE o.status = 'SETTLED' AND NOT o.is_late) AS on_time,
             count(*) FILTER (WHERE (o.status = 'SETTLED' AND o.is_late) OR o.status = 'OVERDUE') AS late,
             count(*) FILTER (WHERE o.status = 'DEFAULTED' OR gc.id IS NOT NULL) AS missed
        FROM contribution_obligations o
        JOIN memberships m ON m.id = o.membership_id
        -- A contribution the guarantee fund paid is still one the member missed.
        LEFT JOIN guarantee_covers gc ON gc.obligation_id = o.id AND gc.status = 'EXECUTED'
       WHERE m.user_id IN (${Prisma.join(userIds.map((id) => Prisma.sql`${id}::uuid`))})
       GROUP BY m.user_id`,
  );
  const badges = await badgeLevels(db);
  for (const id of userIds) out.set(id, trustOf(0, 0, 0, badges));
  for (const r of rows)
    out.set(r.user_id, trustOf(Number(r.on_time), Number(r.late), Number(r.missed), badges));
  return out;
}
