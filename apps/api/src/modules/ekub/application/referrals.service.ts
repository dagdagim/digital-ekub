import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Money } from '../../../common/money/money';
import { OutboxService } from '../../../common/outbox/outbox.service';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { hmacSha256Hex, safeEqualHex } from '../../../common/security/crypto';
import { AppConfigService } from '../../../config/config.service';
import { SystemSettings } from '../../administration/application/system-settings';
import { AuditService } from '../../audit/audit.service';

/** What an invoice line records about the credit it used, so it can be given back. */
export interface CreditUse {
  creditId: string;
  santim: string;
}

/**
 * Referrals: who brought whom into an Ekub (through their invitation, or a shared link with their
 * signed referral code), when that counts (the Ekub started with the person as a member), and the
 * credit earned for every few such people (admin setting `rewards.referrals`), spent off the next
 * plan invoice.
 */
@Injectable()
export class ReferralsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly settings: SystemSettings,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  /** A member's referral code: their id plus a keyed check, so codes cannot be made up. */
  codeFor(userId: string): string {
    return `${Buffer.from(userId.replace(/-/g, ''), 'hex').toString('base64url')}.${this.check(userId)}`;
  }

  /** The member a referral code belongs to, or null if it is not genuine. */
  userOf(code: string | undefined | null): string | null {
    if (!code || code.length > 60) return null;
    const [id, check] = code.split('.');
    if (!id || !check) return null;
    const hex = Buffer.from(id, 'base64url').toString('hex');
    if (hex.length !== 32) return null;
    const userId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    return /^[0-9a-f]{12}$/.test(check) && safeEqualHex(check, this.check(userId)) ? userId : null;
  }

  /** Records who brought the person in; the first referrer for that Ekub wins, never oneself. */
  async recordJoin(tx: Tx, input: { referrerUserId: string; referredUserId: string; groupId: string }) {
    if (input.referrerUserId === input.referredUserId) return;
    await tx.referral.createMany({ data: [input], skipDuplicates: true });
  }

  /** The Ekub started: everyone referred into it who is now an active member counts. */
  async qualify(tx: Tx, groupId: string, now: Date): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ referrer_user_id: string }>>(Prisma.sql`
      UPDATE referrals r
         SET status = 'QUALIFIED', qualified_at = ${now}
       WHERE r.group_id = ${groupId}::uuid
         AND r.status = 'JOINED'
         AND EXISTS (SELECT 1 FROM memberships m
                      WHERE m.group_id = r.group_id AND m.user_id = r.referred_user_id AND m.status = 'ACTIVE')
      RETURNING r.referrer_user_id`);
    for (const referrer of new Set(rows.map((r) => r.referrer_user_id))) await this.reward(tx, referrer);
  }

  /** One credit per milestone (every N qualified referrals); each milestone pays once. */
  private async reward(tx: Tx, userId: string): Promise<void> {
    const program = await this.settings.get('rewards.referrals', tx);
    if (!program.enabled) return;
    const qualified = await tx.referral.count({ where: { referrerUserId: userId, status: 'QUALIFIED' } });
    const amount = Money.parse(program.rewardAmount).santim;
    for (let m = program.qualifiedPerReward; m <= qualified; m += program.qualifiedPerReward) {
      const created = await tx.referralCredit.createMany({
        data: [
          {
            userId,
            amount,
            remaining: amount,
            milestone: m,
            reason: `${m} people joined through you`,
          },
        ],
        skipDuplicates: true,
      });
      if (created.count === 1) {
        await this.audit.record(tx, {
          actorType: 'SYSTEM',
          action: 'referral.credit_granted',
          resourceType: 'user',
          resourceId: userId,
          outcome: 'SUCCESS',
          changes: { milestone: m, amount: Money.ofSantim(amount).toDecimalString() },
        });
        await this.outbox.add(tx, {
          aggregateType: 'user',
          aggregateId: userId,
          eventType: 'referral.rewarded',
          payload: { userId, milestone: m, amount: Money.ofSantim(amount).toJSON() },
        });
      }
    }
  }

  /** Takes credit off an invoice subtotal (oldest credit first, capped by the admin share). */
  async spend(tx: Tx, userId: string, subtotal: bigint): Promise<{ discount: bigint; uses: CreditUse[] }> {
    const program = await this.settings.get('rewards.referrals', tx);
    // The admin's share, but always leave at least 1 ETB to pay so the invoice stays a real payment.
    const share = (subtotal * BigInt(program.maxInvoiceShareBps)) / 10_000n;
    let left = share < subtotal - 100n ? share : subtotal - 100n;
    const uses: CreditUse[] = [];
    if (left <= 0n) return { discount: 0n, uses };
    const credits = await tx.$queryRaw<Array<{ id: string; remaining: bigint }>>(Prisma.sql`
      SELECT id, remaining FROM referral_credits
       WHERE user_id = ${userId}::uuid AND remaining > 0
       ORDER BY created_at
       FOR UPDATE`);
    let discount = 0n;
    for (const c of credits) {
      if (left <= 0n) break;
      const take = c.remaining < left ? c.remaining : left;
      await tx.referralCredit.update({ where: { id: c.id }, data: { remaining: { decrement: take } } });
      uses.push({ creditId: c.id, santim: take.toString() });
      discount += take;
      left -= take;
    }
    if (discount > 0n) {
      await this.audit.record(tx, {
        actorType: 'SYSTEM',
        action: 'referral.credit_used',
        resourceType: 'user',
        resourceId: userId,
        outcome: 'SUCCESS',
        changes: { amount: Money.ofSantim(discount).toDecimalString(), credits: uses.length },
      });
    }
    return { discount, uses };
  }

  /** An unpaid invoice was dropped: its credit can be used again. */
  async giveBack(tx: Tx, uses: CreditUse[]): Promise<void> {
    let total = 0n;
    let userId: string | null = null;
    for (const u of uses) {
      const credit = await tx.referralCredit.update({
        where: { id: u.creditId },
        data: { remaining: { increment: BigInt(u.santim) } },
        select: { userId: true },
      });
      userId = credit.userId;
      total += BigInt(u.santim);
    }
    if (userId && total > 0n) {
      await this.audit.record(tx, {
        actorType: 'SYSTEM',
        action: 'referral.credit_returned',
        resourceType: 'user',
        resourceId: userId,
        outcome: 'SUCCESS',
        changes: { amount: Money.ofSantim(total).toDecimalString() },
      });
    }
  }

  async summary(userId: string) {
    const [program, joined, qualified, credits] = await Promise.all([
      this.settings.get('rewards.referrals'),
      this.prisma.referral.count({ where: { referrerUserId: userId } }),
      this.prisma.referral.count({ where: { referrerUserId: userId, status: 'QUALIFIED' } }),
      this.prisma.referralCredit.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);
    const available = credits.reduce((a, c) => a + c.remaining, 0n);
    const per = program.qualifiedPerReward;
    return {
      code: this.codeFor(userId),
      programme: {
        enabled: program.enabled,
        qualifiedPerReward: per,
        rewardAmount: Money.parse(program.rewardAmount).toJSON(),
      },
      joined,
      qualified,
      toNextReward: program.enabled ? per - (qualified % per) : null,
      available: Money.ofSantim(available).toJSON(),
      credits: credits.map((c) => ({
        id: c.id,
        amount: Money.ofSantim(c.amount).toJSON(),
        remaining: Money.ofSantim(c.remaining).toJSON(),
        reason: c.reason,
        createdAt: c.createdAt,
      })),
    };
  }

  private check(userId: string): string {
    return hmacSha256Hex(this.config.hmacPepper, `referral:${userId}`).slice(0, 12);
  }
}
