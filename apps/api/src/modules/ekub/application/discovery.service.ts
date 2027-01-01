import { Injectable } from '@nestjs/common';
import { ContributionFrequency, Prisma } from '@prisma/client';
import { Trust, trustForUsers } from '../../../common/domain/trust';
import { AppError } from '../../../common/errors/app-error';
import { decodeCursor, encodeCursor, Page } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { AppConfigService } from '../../../config/config.service';
import { goalView } from '../domain/goal';
import { rulesFromRow, rulesView } from '../domain/rules';
import { ApplicationsService } from './applications.service';
import { isUuid } from './group-access';

export type DiscoverySort = 'startDate' | 'amount' | '-createdAt' | 'capacity';

export interface DiscoveryQuery {
  q?: string;
  minAmount?: string;
  maxAmount?: string;
  frequency?: ContributionFrequency;
  startsAfter?: string;
  startsBefore?: string;
  hasCapacity?: boolean;
  verifiedOnly?: boolean;
  sort?: DiscoverySort;
  limit: number;
  cursor?: string;
}

interface ViewRow {
  id: string;
  reference_code: string;
  name: string;
  description: string | null;
  created_at: Date;
  goal_name: string | null;
  goal_amount: bigint | null;
  contribution_amount: bigint;
  currency: string;
  frequency: ContributionFrequency;
  max_members: number;
  number_of_rounds: number;
  available_slots: number;
  start_date: Date;
  min_kyc_level: string;
  verification_status: string;
  organizer_display_name: string;
  organizer_verified: boolean;
  organizer_groups_completed: number;
  payments_per_round: number;
  managed_by_platform: boolean;
}

/** Sort column (whitelisted identifiers only), direction, and how the cursor key is read back. */
const SORTS: Record<
  DiscoverySort,
  { column: string; desc: boolean; key: (r: ViewRow) => string; cast: string }
> = {
  startDate: {
    column: 'start_date',
    desc: false,
    key: (r) => r.start_date.toISOString().slice(0, 10),
    cast: 'date',
  },
  amount: {
    column: 'contribution_amount',
    desc: false,
    key: (r) => r.contribution_amount.toString(),
    cast: 'bigint',
  },
  '-createdAt': {
    column: 'created_at',
    desc: true,
    key: (r) => r.created_at.toISOString(),
    cast: 'timestamptz',
  },
  capacity: { column: 'available_slots', desc: true, key: (r) => String(r.available_slots), cast: 'int' },
};

/**
 * Public discovery (docs/05 §6) served from the `ekub_discovery_view` read model, which holds
 * only PUBLIC + RECRUITING + VERIFIED groups. Responses are a strict whitelist: no member
 * identities, no organizer phone, no risk data.
 */
@Injectable()
export class DiscoveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly applications: ApplicationsService,
  ) {}

  async search(q: DiscoveryQuery): Promise<Page<DiscoveryItemView> & { featured: DiscoveryItemView[] }> {
    this.assertEnabled();
    const sort = SORTS[q.sort ?? 'startDate'];
    const where: Prisma.Sql[] = [Prisma.sql`TRUE`];
    if (q.q) where.push(Prisma.sql`name ILIKE ${`%${escapeLike(q.q)}%`} ESCAPE '\\'`);
    if (q.minAmount)
      where.push(Prisma.sql`contribution_amount >= ${Money.parse(q.minAmount, 'ETB', 'minAmount').santim}`);
    if (q.maxAmount)
      where.push(Prisma.sql`contribution_amount <= ${Money.parse(q.maxAmount, 'ETB', 'maxAmount').santim}`);
    if (q.frequency) where.push(Prisma.sql`frequency = ${q.frequency}::"ContributionFrequency"`);
    if (q.startsAfter) where.push(Prisma.sql`start_date >= ${q.startsAfter}::date`);
    if (q.startsBefore) where.push(Prisma.sql`start_date <= ${q.startsBefore}::date`);
    if (q.hasCapacity) where.push(Prisma.sql`available_slots > 0`);
    const after = decodeCursor(q.cursor);
    if (after?.k !== undefined) {
      const col = Prisma.raw(sort.column);
      const cast = Prisma.raw(sort.cast);
      where.push(
        sort.desc
          ? Prisma.sql`(${col} < ${after.k}::${cast} OR (${col} = ${after.k}::${cast} AND id < ${after.id}::uuid))`
          : Prisma.sql`(${col} > ${after.k}::${cast} OR (${col} = ${after.k}::${cast} AND id > ${after.id}::uuid))`,
      );
    }
    const order = Prisma.raw(
      `${sort.column} ${sort.desc ? 'DESC' : 'ASC'}, id ${sort.desc ? 'DESC' : 'ASC'}`,
    );
    const rows = await this.prisma.$queryRaw<ViewRow[]>`
      SELECT * FROM ekub_discovery_view
       WHERE ${Prisma.join(where, ' AND ')}
       ORDER BY ${order}
       LIMIT ${q.limit + 1}`;
    const hasMore = rows.length > q.limit;
    const page = hasMore ? rows.slice(0, q.limit) : rows;
    const last = page[page.length - 1];
    // Paid featured listings: a short strip above the first page (same filters), rotated hourly so
    // every featured Ekub gets its turn; the list below keeps its own order and paging.
    const featuredRows = after
      ? []
      : await this.prisma.$queryRaw<ViewRow[]>`
          SELECT * FROM ekub_discovery_view
           WHERE id IN (SELECT id FROM ekub_groups WHERE featured_until > now())
             AND ${Prisma.join(where, ' AND ')}
           ORDER BY md5(id::text || to_char(now(), 'YYYYMMDDHH24'))
           LIMIT ${FEATURED_STRIP}`;
    const featuredIds = new Set(
      (
        await this.prisma.ekubGroup.findMany({
          where: { id: { in: page.map((r) => r.id) }, featuredUntil: { gt: new Date() } },
          select: { id: true },
        })
      ).map((g) => g.id),
    );
    const trust = await this.organizerTrust([...page, ...featuredRows].map((r) => r.id));
    return {
      featured: featuredRows.map((r) => ({ ...item(r, trust.get(r.id)!), featured: true })),
      data: page.map((r) => ({ ...item(r, trust.get(r.id)!), featured: featuredIds.has(r.id) })),
      page: {
        nextCursor: hasMore && last ? encodeCursor({ k: sort.key(last), id: last.id }) : null,
        limit: q.limit,
      },
    };
  }

  async get(id: string) {
    const row = await this.row(id);
    const group = await this.prisma.ekubGroup.findUniqueOrThrow({
      where: { id },
      include: { currentRuleVersion: true },
    });
    const rules = group.currentRuleVersion!;
    const trust = await this.organizerTrust([id]);
    return {
      ...item(row, trust.get(id)!),
      featured: Boolean(group.featuredUntil && group.featuredUntil > new Date()),
      rules: rulesView(rulesFromRow(rules), {
        version: rules.version,
        status: rules.status,
        hash: rules.agreementHash,
      }),
    };
  }

  async eligibility(userId: string, id: string) {
    await this.row(id);
    const group = await this.prisma.ekubGroup.findUniqueOrThrow({ where: { id } });
    const rules = await this.prisma.ekubRuleVersion.findUniqueOrThrow({
      where: { id: group.currentRuleVersionId! },
    });
    return this.applications.eligibility(userId, group, rules);
  }

  /** The organizer's trust (stars) for each listed Ekub, by group id: one query for the page. */
  private async organizerTrust(groupIds: string[]): Promise<Map<string, Trust>> {
    const groups = await this.prisma.ekubGroup.findMany({
      where: { id: { in: groupIds } },
      select: { id: true, organizerId: true },
    });
    const byUser = await trustForUsers(this.prisma, [...new Set(groups.map((g) => g.organizerId))]);
    return new Map(groups.map((g) => [g.id, byUser.get(g.organizerId)!]));
  }

  /** Rebuilds the read model; CONCURRENTLY keeps it readable during the refresh. */
  async refresh(): Promise<void> {
    await this.prisma.$executeRaw`REFRESH MATERIALIZED VIEW CONCURRENTLY ekub_discovery_view`;
  }

  private async row(id: string): Promise<ViewRow> {
    this.assertEnabled();
    if (!isUuid(id)) throw new AppError('NOT_FOUND');
    const [row] = await this.prisma.$queryRaw<
      ViewRow[]
    >`SELECT * FROM ekub_discovery_view WHERE id = ${id}::uuid`;
    if (!row) throw new AppError('NOT_FOUND');
    return row;
  }

  private assertEnabled(): void {
    if (!this.config.get('PUBLIC_EKUB_ENABLED')) throw new AppError('PUBLIC_EKUB_DISABLED');
  }
}

type DiscoveryItemView = ReturnType<typeof item> & { featured: boolean };

/** At most this many featured Ekubs above the list. */
const FEATURED_STRIP = 3;

function item(r: ViewRow, organizerTrust: Trust) {
  const amount = Money.ofSantim(BigInt(r.contribution_amount));
  const k = Number(r.payments_per_round ?? 1);
  // What one winner receives: a share from every member for every payment of the round.
  const pot = amount.multiply(r.number_of_rounds * k);
  return {
    id: r.id,
    referenceCode: r.reference_code,
    name: r.name,
    description: r.description,
    contribution: amount.toJSON(),
    frequency: r.frequency,
    paymentsPerRound: k,
    maxMembers: r.max_members,
    availableSlots: r.available_slots,
    startDate: r.start_date.toISOString().slice(0, 10),
    payoutPerRound: pot.toJSON(),
    runByDigitalEkub: Boolean(r.managed_by_platform),
    organizer: {
      // Staff open company-run Ekubs: members see the company, never a staff member's name.
      displayName: r.managed_by_platform ? 'Digital Ekub' : r.organizer_display_name,
      verified: r.organizer_verified,
      groupsCompleted: Number(r.organizer_groups_completed),
      trust: organizerTrust,
    },
    verificationStatus: r.verification_status,
    minKycLevel: r.min_kyc_level,
    goal: goalView(
      { goalName: r.goal_name, goalAmount: r.goal_amount === null ? null : BigInt(r.goal_amount) },
      pot,
    ),
  };
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
