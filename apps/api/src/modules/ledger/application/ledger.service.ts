import { Injectable } from '@nestjs/common';
import type { ActorType, LedgerAccount, LedgerBook, LedgerTransaction, Prisma } from '@prisma/client';
import { AppError } from '../../../common/errors/app-error';
import { Money } from '../../../common/money/money';
import { PrismaService, Tx } from '../../../common/persistence/prisma.service';
import { ADDIS_ABABA_TZ, Clock } from '../../../common/time/clock';
import { utcToZonedDate } from '../../ekub/domain/schedule';
import { AccountDefinition, groupAccounts, providerAccounts } from '../domain/accounts';
import { imbalance, JournalDraft, JournalLine, reversalOf } from '../domain/templates';

export interface PostedBy {
  type: ActorType;
  id?: string | null;
}

export interface TrialBalanceRow {
  code: string;
  type: string;
  debitTotal: Money;
  creditTotal: Money;
  balance: Money;
}

export interface TrialBalance {
  book: LedgerBook;
  asOf: Date | null;
  totalDebits: Money;
  totalCredits: Money;
  balanced: boolean;
  accounts: TrialBalanceRow[];
}

type LineKey = string;
const lineKey = (l: { accountCode: string; direction: string; amount: bigint }): LineKey =>
  `${l.accountCode}|${l.direction}|${l.amount}`;

/**
 * The only entry point to the ledger (docs/08 §5). Always called inside the caller's
 * transaction so a journal and the domain change it records commit together.
 *
 * Lock order (deadlock-free across all money flows): group row → domain rows → balance rows in
 * ascending account id → audit chain lock. Callers therefore post before they audit.
 */
@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /** Today's accounting date in Addis Ababa. */
  effectiveDate(at: Date = this.clock.now()): Date {
    return new Date(`${utcToZonedDate(at, ADDIS_ABABA_TZ)}T00:00:00Z`);
  }

  async post(
    tx: Tx,
    draft: JournalDraft & { reversesTransactionId?: string },
    postedBy: PostedBy,
  ): Promise<LedgerTransaction> {
    const accounts = await this.validate(tx, draft);

    const metadata = draft.metadata ? JSON.stringify(draft.metadata) : null;
    const inserted = await tx.$queryRaw<Array<{ id: string }>>`
      INSERT INTO ledger_transactions
        (book, type, idempotency_key, description, effective_date, posted_by_type, posted_by_id,
         reverses_transaction_id, source_type, source_id, group_id, metadata)
      VALUES
        (${draft.book}::"LedgerBook", ${draft.type}::"LedgerTransactionType", ${draft.idempotencyKey},
         ${draft.description}, ${this.effectiveDate()}::date, ${postedBy.type}::"ActorType",
         ${postedBy.id ?? null}::uuid, ${draft.reversesTransactionId ?? null}::uuid, ${draft.source.type},
         ${draft.source.id}::uuid, ${draft.groupId ?? null}::uuid, ${metadata}::jsonb)
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id`;

    if (inserted.length === 0) return this.replay(tx, draft);
    const txnId = inserted[0]!.id;

    // Balance rows: create missing ones, then lock all in ascending account id (deterministic).
    const ids = [...new Set(draft.lines.map((l) => accounts.get(l.accountCode)!.id))].sort();
    for (const id of ids) {
      await tx.$executeRaw`INSERT INTO ledger_account_balances (account_id, updated_at)
        VALUES (${id}::uuid, now()) ON CONFLICT (account_id) DO NOTHING`;
    }
    const locked = await tx.$queryRaw<Array<{ account_id: string; balance: bigint }>>`
      SELECT account_id, balance FROM ledger_account_balances
       WHERE account_id = ANY(${ids}::uuid[]) ORDER BY account_id FOR UPDATE`;
    const current = new Map(locked.map((r) => [r.account_id, r.balance]));

    await tx.ledgerEntry.createMany({
      data: draft.lines.map((l, i) => ({
        transactionId: txnId,
        lineNumber: i + 1,
        accountId: accounts.get(l.accountCode)!.id,
        direction: l.direction,
        amount: l.amount.santim,
        currency: 'ETB',
      })),
    });

    for (const id of ids) {
      const account = [...accounts.values()].find((a) => a.id === id)!;
      const mine = draft.lines.filter((l) => l.accountCode === account.code);
      const debit = mine
        .filter((l) => l.direction === 'DEBIT')
        .reduce((s, l) => s.add(l.amount), Money.zero());
      const credit = mine
        .filter((l) => l.direction === 'CREDIT')
        .reduce((s, l) => s.add(l.amount), Money.zero());
      const delta = account.normalBalance === 'DEBIT' ? debit.subtract(credit) : credit.subtract(debit);
      const next = Money.ofSantim(current.get(id) ?? 0n).add(delta);
      if (next.isNegative() && !account.allowNegative) {
        throw new AppError('LEDGER_INSUFFICIENT_BALANCE', `Account ${account.code} would go negative`, {
          account: account.code,
        });
      }
      await tx.ledgerAccountBalance.update({
        where: { accountId: id },
        data: {
          debitTotal: { increment: debit.santim },
          creditTotal: { increment: credit.santim },
          balance: { increment: delta.santim },
          entryCount: { increment: BigInt(mine.length) },
          version: { increment: 1 },
        },
      });
    }
    return tx.ledgerTransaction.findUniqueOrThrow({ where: { id: txnId } });
  }

  /** Posts the mirror of a journal (docs/08 §6). A journal is reversed at most once. */
  async reverse(tx: Tx, originalId: string, reason: string, postedBy: PostedBy): Promise<LedgerTransaction> {
    const original = await tx.ledgerTransaction.findUniqueOrThrow({
      where: { id: originalId },
      include: { entries: { include: { account: true }, orderBy: { lineNumber: 'asc' } }, reversedBy: true },
    });
    if (original.type === 'REVERSAL')
      throw new AppError('LEDGER_INVALID_JOURNAL', 'A reversal cannot be reversed');
    if (original.reversedBy) return original.reversedBy;
    const draft = reversalOf({
      id: original.id,
      book: original.book,
      sourceType: original.sourceType,
      sourceId: original.sourceId,
      groupId: original.groupId,
      reason,
      lines: original.entries.map((e) => ({
        accountCode: e.account.code,
        direction: e.direction,
        amount: Money.ofSantim(e.amount),
      })),
    });
    return this.post(tx, { ...draft, reversesTransactionId: original.id }, postedBy);
  }

  /** Current balance from the projection, or historical balance recomputed from entries. */
  async balance(code: string, opts: { asOf?: Date; db?: Tx | PrismaService } = {}): Promise<Money> {
    const db = opts.db ?? this.prisma;
    const account = await db.ledgerAccount.findUnique({ where: { code }, include: { balance: true } });
    if (!account) return Money.zero();
    if (!opts.asOf) return Money.ofSantim(account.balance?.balance ?? 0n);
    const rows = await db.$queryRaw<Array<{ dr: bigint | null; cr: bigint | null }>>`
      SELECT (SUM(amount) FILTER (WHERE direction = 'DEBIT'))::bigint  AS dr,
             (SUM(amount) FILTER (WHERE direction = 'CREDIT'))::bigint AS cr
        FROM ledger_entries WHERE account_id = ${account.id}::uuid AND created_at <= ${opts.asOf}`;
    const debit = Money.ofSantim(rows[0]?.dr ?? 0n);
    const credit = Money.ofSantim(rows[0]?.cr ?? 0n);
    return account.normalBalance === 'DEBIT' ? debit.subtract(credit) : credit.subtract(debit);
  }

  async trialBalance(book: LedgerBook, asOf?: Date): Promise<TrialBalance> {
    const rows = await this.prisma.$queryRaw<
      Array<{ code: string; type: string; normal: string; dr: bigint | null; cr: bigint | null }>
    >`
      SELECT a.code, a.type::text AS type, a.normal_balance::text AS normal,
             (SUM(e.amount) FILTER (WHERE e.direction = 'DEBIT'))::bigint  AS dr,
             (SUM(e.amount) FILTER (WHERE e.direction = 'CREDIT'))::bigint AS cr
        FROM ledger_accounts a
        JOIN ledger_entries e ON e.account_id = a.id
       WHERE a.book = ${book}::"LedgerBook" AND e.created_at <= ${asOf ?? new Date('9999-12-31')}
       GROUP BY a.code, a.type, a.normal_balance
       ORDER BY a.code`;
    let totalDebits = Money.zero();
    let totalCredits = Money.zero();
    const accounts = rows.map((r) => {
      const debitTotal = Money.ofSantim(r.dr ?? 0n);
      const creditTotal = Money.ofSantim(r.cr ?? 0n);
      totalDebits = totalDebits.add(debitTotal);
      totalCredits = totalCredits.add(creditTotal);
      return {
        code: r.code,
        type: r.type,
        debitTotal,
        creditTotal,
        balance: r.normal === 'DEBIT' ? debitTotal.subtract(creditTotal) : creditTotal.subtract(debitTotal),
      };
    });
    return {
      book,
      asOf: asOf ?? null,
      totalDebits,
      totalCredits,
      balanced: totalDebits.equals(totalCredits),
      accounts,
    };
  }

  async ensureAccount(tx: Tx, def: AccountDefinition): Promise<LedgerAccount> {
    return tx.ledgerAccount.upsert({ where: { code: def.code }, create: def, update: {} });
  }

  async ensureProviderAccounts(tx: Tx, providerCode: string, providerId: string): Promise<void> {
    for (const def of providerAccounts(providerCode, providerId)) await this.ensureAccount(tx, def);
  }

  async ensureGroupAccounts(tx: Tx, groupId: string, custodial: boolean): Promise<void> {
    for (const def of groupAccounts(groupId, custodial)) await this.ensureAccount(tx, def);
  }

  // ---------------------------------------------------------------- internals

  /** In-memory validation (docs/08 §5 step 1); the DB triggers are the backstop. */
  private async validate(tx: Tx, draft: JournalDraft): Promise<Map<string, LedgerAccount>> {
    const fail = (detail: string): never => {
      throw new AppError('LEDGER_INVALID_JOURNAL', detail, { idempotencyKey: draft.idempotencyKey });
    };
    if (draft.lines.length < 2) fail('A journal needs at least two lines');
    for (const l of draft.lines) {
      if (!l.amount.isPositive()) fail('Every line amount must be positive');
      if (l.amount.currency !== 'ETB') fail('Only ETB is supported');
    }
    if (imbalance(draft.lines) !== 0n) fail('Debits and credits differ');
    const codes = [...new Set(draft.lines.map((l) => l.accountCode))];
    const found = await tx.ledgerAccount.findMany({ where: { code: { in: codes } } });
    const accounts = new Map(found.map((a) => [a.code, a]));
    for (const code of codes) {
      const a = accounts.get(code);
      if (!a) fail(`Unknown account ${code}`);
      else if (!a.isActive) fail(`Inactive account ${code}`);
      else if (a.book !== draft.book) fail(`Account ${code} is outside the ${draft.book} book`);
    }
    return accounts;
  }

  /** Idempotent replay: the same event returns the original journal; different lines are a bug or an attack. */
  private async replay(tx: Tx, draft: JournalDraft): Promise<LedgerTransaction> {
    const existing = await tx.ledgerTransaction.findUniqueOrThrow({
      where: { idempotencyKey: draft.idempotencyKey },
      include: { entries: { include: { account: { select: { code: true } } } } },
    });
    const stored = existing.entries
      .map((e) => lineKey({ accountCode: e.account.code, direction: e.direction, amount: e.amount }))
      .sort();
    const wanted = draft.lines
      .map((l: JournalLine) =>
        lineKey({ accountCode: l.accountCode, direction: l.direction, amount: l.amount.santim }),
      )
      .sort();
    if (stored.length !== wanted.length || stored.some((k, i) => k !== wanted[i])) {
      throw new AppError('LEDGER_IDEMPOTENCY_CONFLICT', 'Journal already posted with different lines', {
        idempotencyKey: draft.idempotencyKey,
      });
    }
    const { entries: _entries, ...txn } = existing;
    return txn;
  }
}

/** JSON shape of a journal for admin views. */
export function journalView(
  txn: LedgerTransaction & {
    entries: Array<{ lineNumber: number; direction: string; amount: bigint; account: { code: string } }>;
  },
): Prisma.JsonObject {
  return {
    id: txn.id,
    book: txn.book,
    type: txn.type,
    idempotencyKey: txn.idempotencyKey,
    description: txn.description,
    effectiveDate: txn.effectiveDate.toISOString().slice(0, 10),
    postedAt: txn.postedAt.toISOString(),
    postedByType: txn.postedByType,
    sourceType: txn.sourceType,
    sourceId: txn.sourceId,
    groupId: txn.groupId,
    reversesTransactionId: txn.reversesTransactionId,
    entries: txn.entries
      .sort((a, b) => a.lineNumber - b.lineNumber)
      .map((e) => ({
        line: e.lineNumber,
        account: e.account.code,
        direction: e.direction,
        amount: Money.ofSantim(e.amount).toJSON(),
      })),
  };
}
