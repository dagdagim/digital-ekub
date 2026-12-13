import { Injectable, Logger } from '@nestjs/common';
import { LedgerBook, Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { LedgerService } from './ledger.service';
import { SystemFlags } from './system-flags';

export interface IntegrityFinding {
  check: string;
  subject: string;
  detail: Record<string, string | number | null>;
}

export interface IntegrityReport {
  checkedAt: string;
  ok: boolean;
  accountsChecked: number;
  findings: IntegrityFinding[];
}

/**
 * Nightly `ledger.integrity` (docs/08 §7-8): recompute every balance from entries, check each
 * book's trial balance and the cross-table consistency rules. Any finding raises a CRITICAL risk
 * event and pauses payouts until staff investigate.
 */
@Injectable()
export class LedgerIntegrityService {
  private readonly logger = new Logger('LedgerIntegrity');

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly flags: SystemFlags,
  ) {}

  async run(): Promise<IntegrityReport> {
    const findings: IntegrityFinding[] = [];

    // 1. Projection = recomputed balance, per account.
    const drift = await this.prisma.$queryRaw<
      Array<{
        code: string;
        projected: bigint | null;
        computed: bigint;
        entries_projected: bigint | null;
        entries: bigint;
      }>
    >`
      WITH computed AS (
        SELECT a.id, a.code,
               COALESCE(SUM(CASE WHEN e.direction = a.normal_balance THEN e.amount ELSE -e.amount END), 0)::bigint AS computed,
               COUNT(e.id)::bigint AS entries
          FROM ledger_accounts a
          LEFT JOIN ledger_entries e ON e.account_id = a.id
         GROUP BY a.id, a.code)
      SELECT c.code, b.balance AS projected, c.computed, b.entry_count AS entries_projected, c.entries
        FROM computed c
        LEFT JOIN ledger_account_balances b ON b.account_id = c.id
       WHERE COALESCE(b.balance, 0) <> c.computed OR COALESCE(b.entry_count, 0) <> c.entries`;
    for (const d of drift) {
      findings.push({
        check: 'PROJECTION_MATCHES_ENTRIES',
        subject: d.code,
        detail: {
          projected: String(d.projected ?? 0n),
          computed: String(d.computed),
          projectedEntries: String(d.entries_projected ?? 0n),
          entries: String(d.entries),
        },
      });
    }

    // 2. Trial balance per book.
    for (const book of ['CUSTODY', 'TRACKING'] as LedgerBook[]) {
      const tb = await this.ledger.trialBalance(book);
      if (!tb.balanced) {
        findings.push({
          check: 'TRIAL_BALANCE',
          subject: book,
          detail: { debits: tb.totalDebits.toDecimalString(), credits: tb.totalCredits.toDecimalString() },
        });
      }
    }

    // 3. Every confirmed contribution has its journal; every journal-backed contribution is confirmed or reversed.
    const unposted = await this.prisma.contribution.findMany({
      where: { status: 'CONFIRMED', ledgerTransactionId: null },
      select: { id: true },
      take: 100,
    });
    for (const c of unposted) {
      findings.push({ check: 'CONFIRMED_CONTRIBUTION_POSTED', subject: c.id, detail: {} });
    }

    // 4. Custodial obligations settled only by provider-verified contributions.
    const settledWithout = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT o.id FROM contribution_obligations o
        JOIN ekub_groups g ON g.id = o.group_id
       WHERE o.status = 'SETTLED' AND g.operating_mode <> 'TRACKING'
         AND NOT EXISTS (SELECT 1 FROM contributions c WHERE c.obligation_id = o.id
                          AND c.status = 'CONFIRMED' AND c.evidence_class = 'PROVIDER_VERIFIED')
       LIMIT 100`;
    for (const o of settledWithout) {
      findings.push({ check: 'SETTLED_CUSTODIAL_OBLIGATION_VERIFIED', subject: o.id, detail: {} });
    }

    // 5. Payout attempts carry the journals their status implies.
    const payouts = await this.prisma.$queryRaw<Array<{ id: string; status: string }>>`
      SELECT p.id, p.status::text AS status FROM payouts p
        JOIN payout_requests r ON r.id = p.payout_request_id
        JOIN ekub_groups g ON g.id = r.group_id
       WHERE g.operating_mode <> 'TRACKING' AND (
             (p.status = 'CONFIRMED' AND (p.reserve_ledger_txn_id IS NULL OR p.settle_ledger_txn_id IS NULL))
          OR (p.status = 'FAILED' AND p.reserve_ledger_txn_id IS NOT NULL AND p.release_ledger_txn_id IS NULL)
          OR (p.status IN ('SUBMITTED', 'NEEDS_REVIEW') AND p.reserve_ledger_txn_id IS NULL))
       LIMIT 100`;
    for (const p of payouts) {
      findings.push({ check: 'PAYOUT_JOURNALS_COMPLETE', subject: p.id, detail: { status: p.status } });
    }

    const accountsChecked = await this.prisma.ledgerAccount.count();
    const report: IntegrityReport = {
      checkedAt: new Date().toISOString(),
      ok: findings.length === 0,
      accountsChecked,
      findings,
    };
    if (!report.ok) await this.raise(report);
    return report;
  }

  private async raise(report: IntegrityReport): Promise<void> {
    const drift = report.findings.some((f) => f.check === 'PROJECTION_MATCHES_ENTRIES');
    this.logger.error({ findings: report.findings.length }, 'ledger integrity check failed; payouts paused');
    await this.prisma.inTransaction(async (tx) => {
      await tx.riskEvent.create({
        data: {
          type: drift ? 'LEDGER_PROJECTION_DRIFT' : 'LEDGER_INTEGRITY_FAILURE',
          severity: 'CRITICAL',
          isBlocking: false,
          details: { findings: report.findings.slice(0, 50) } as unknown as Prisma.InputJsonValue,
        },
      });
      await this.flags.pausePayouts(tx, drift ? 'LEDGER_PROJECTION_DRIFT' : 'LEDGER_INTEGRITY_FAILURE');
    });
  }
}
