import { Injectable } from '@nestjs/common';
import type { KycLevel, PlanTier } from '@prisma/client';
import { kycAtLeast } from '../../../common/domain/kyc-level';
import { Money } from '../../../common/money/money';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { Clock } from '../../../common/time/clock';
import { AppConfigService } from '../../../config/config.service';
import { PermissionService } from '../../access-control/application/permission.service';
import { SystemSettings } from '../../administration/application/system-settings';

export interface Entitlements {
  tier: PlanTier;
  maxActiveGroups: number;
  maxMembersPerGroup: number;
  /**
   * Biggest pot a round (contribution × members), in santim, for Ekubs whose members pay the
   * organizer or each winner; null when the plan sets none (and on the free tier, which cannot
   * run those Ekubs at all).
   */
  maxPotPerRound: bigint | null;
  publicGroups: boolean;
  /** Organizer report types the plan includes (docs/05 §14); FREE has none. */
  reports: string[];
}

export interface Capabilities {
  canOrganize: boolean;
  canCreatePublicEkub: boolean;
  maxActiveGroups: number;
  /** Needed for Ekubs whose members pay the organizer or each winner (groups.service). */
  paidPlan: boolean;
  /**
   * Ekubs paid through the Digital Ekub account can be created: custody is switched on and a company
   * account is active. They need the organizer agreement, not a plan.
   */
  companyEkubs: boolean;
  /** Ekubs where Digital Ekub collects the money (custody) can be created now. */
  collectedEkubs: boolean;
  /** Birr ("50000.00"): see Entitlements.maxPotPerRound; null when the plan sets none. */
  maxPotPerRound: string | null;
}

/** A plan's birr limit ("50000.00") in santim; anything else means no limit. */
function santim(v: unknown): bigint | null {
  if (typeof v !== 'string' || !/^\d{1,13}\.\d{2}$/.test(v)) return null;
  const n = BigInt(v.replace('.', ''));
  return n > 0n ? n : null;
}

/** Group statuses that count against the organizer's active-group limit. */
export const COUNTED_GROUP_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'RECRUITING',
  'READY',
  'ACTIVE',
  'SUSPENDED',
] as const;

/**
 * Plan entitlements (docs/17 D-22): a paid subscription's plan limits, or the FREE tier
 * (private TRACKING groups only) when the user has none.
 */
@Injectable()
export class EntitlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly clock: Clock,
    private readonly permissions: PermissionService,
    private readonly settings: SystemSettings,
  ) {}

  async of(userId: string, db: Tx | PrismaService = this.prisma): Promise<Entitlements> {
    const sub = await db.subscription.findFirst({
      where: {
        userId,
        status: { in: ['TRIALING', 'ACTIVE', 'PAST_DUE'] },
        currentPeriodEnd: { gt: this.clock.now() },
      },
      include: { plan: true },
    });
    const free: Entitlements = {
      tier: 'FREE',
      maxActiveGroups: this.config.get('FREE_PLAN_MAX_ACTIVE_GROUPS'),
      // Admin-set in the staff portal; the deployment default applies until it is.
      maxMembersPerGroup:
        (await this.settings.get('plans.free_max_members', db)) ?? this.config.get('FREE_PLAN_MAX_MEMBERS'),
      maxPotPerRound: null,
      publicGroups: false,
      reports: [],
    };
    if (!sub) return free;
    const limits = (sub.plan.limits ?? {}) as Record<string, unknown>;
    const int = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : fallback;
    return {
      tier: sub.plan.tier,
      maxActiveGroups: int(limits.maxActiveGroups, free.maxActiveGroups),
      maxMembersPerGroup: Math.min(500, int(limits.maxMembersPerGroup, free.maxMembersPerGroup)),
      maxPotPerRound: santim(limits.maxPotPerRound),
      publicGroups: limits.publicGroups === true,
      reports: Array.isArray(limits.reports)
        ? limits.reports.filter((r): r is string => typeof r === 'string')
        : [],
    };
  }

  async capabilities(user: { id: string; status: string; kycLevel: KycLevel }): Promise<Capabilities> {
    const ent = await this.of(user.id);
    const canOrganize = user.status === 'ACTIVE' && kycAtLeast(user.kycLevel, 'L1_BASIC');
    const perms = await this.permissions.permissionsOf(user.id);
    return {
      canOrganize,
      canCreatePublicEkub:
        canOrganize &&
        this.config.get('PUBLIC_EKUB_ENABLED') &&
        perms.has('ekub:create_public') &&
        kycAtLeast(user.kycLevel, 'L2_VERIFIED') &&
        ent.publicGroups,
      maxActiveGroups: ent.maxActiveGroups,
      paidPlan: ent.tier !== 'FREE',
      companyEkubs:
        canOrganize &&
        (this.config.get('COMPANY_ACCOUNT_EKUBS_ENABLED') || this.config.get('CUSTODY_ENABLED')) &&
        (await this.prisma.companyAccount.count({ where: { status: 'ACTIVE' } })) > 0,
      collectedEkubs: canOrganize && this.config.get('CUSTODY_ENABLED'),
      maxPotPerRound:
        ent.maxPotPerRound === null ? null : Money.ofSantim(ent.maxPotPerRound).toDecimalString(),
    };
  }
}
