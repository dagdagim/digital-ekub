import { randomUUID } from 'node:crypto';
import { Money } from '../../src/common/money/money';
import { OutboxService } from '../../src/common/outbox/outbox.service';
import { LedgerIntegrityService } from '../../src/modules/ledger/application/integrity.service';
import { LedgerService } from '../../src/modules/ledger/application/ledger.service';
import { SystemFlags } from '../../src/modules/ledger/application/system-flags';
import { Accounts, PlatformAccount } from '../../src/modules/ledger/domain/accounts';
import {
  contributionReceived,
  JournalDraft,
  payoutReserved,
  reconciliationAdjustment,
} from '../../src/modules/ledger/domain/templates';
import { activeGroup, CUSTODY_ENV } from '../helpers/finance';
import { createStaff, createTestApp, TestApp } from '../helpers/test-app';

let t: TestApp;
let groupId: string;
let trackingGroupId: string;

beforeAll(async () => {
  t = await createTestApp(CUSTODY_ENV);
  groupId = (await activeGroup(t, { custodial: true })).id;
  trackingGroupId = (await activeGroup(t)).id;
  const sandboxRow = await t.prisma.paymentProvider.findUniqueOrThrow({ where: { code: 'SANDBOX' } });
  await t.prisma.inTransaction((tx) =>
    t.app.get(LedgerService).ensureProviderAccounts(tx, 'SANDBOX', sandboxRow.id),
  );
});
afterAll(async () => {
  await t.close();
});

const ledger = () => t.app.get(LedgerService);
const ETB = (s: string) => Money.parse(s);
const SYSTEM = { type: 'SYSTEM' as const };

function adjustment(lines: JournalDraft['lines'], key = randomUUID()): JournalDraft {
  return reconciliationAdjustment({ approvalId: key, book: 'CUSTODY', description: 'ledger test', lines });
}
const capital = (amount: string): JournalDraft['lines'] => [
  { accountCode: PlatformAccount.PROVIDER_FEES, direction: 'DEBIT', amount: ETB(amount) },
  { accountCode: PlatformAccount.PLATFORM_CAPITAL, direction: 'CREDIT', amount: ETB(amount) },
];
const post = (draft: JournalDraft) => t.prisma.inTransaction((tx) => ledger().post(tx, draft, SYSTEM));
const balance = async (code: string) => (await ledger().balance(code)).santim;

/** Inserts a journal with raw rows, bypassing the posting service (DB-level checks only). */
async function rawJournal(
  lines: Array<{ code: string; direction: 'DEBIT' | 'CREDIT'; amount: bigint }>,
  book = 'CUSTODY',
) {
  await t.prisma.$transaction(async (tx) => {
    const txn = await tx.ledgerTransaction.create({
      data: {
        book: book as 'CUSTODY',
        type: 'RECONCILIATION_ADJUSTMENT',
        idempotencyKey: `raw-${randomUUID()}`,
        description: 'raw test',
        effectiveDate: new Date(),
        postedByType: 'SYSTEM',
        sourceType: 'TEST',
        sourceId: randomUUID(),
      },
    });
    let n = 1;
    for (const l of lines) {
      const account = await tx.ledgerAccount.findUniqueOrThrow({ where: { code: l.code } });
      await tx.ledgerEntry.create({
        data: {
          transactionId: txn.id,
          lineNumber: n++,
          accountId: account.id,
          direction: l.direction,
          amount: l.amount,
        },
      });
    }
  });
}

// ====================================================================== LED-02

describe('LED-02 atomic rollback', () => {
  it('a failure after posting leaves no journal, no balance change and no outbox event', async () => {
    const key = randomUUID();
    const before = await balance(PlatformAccount.PROVIDER_FEES);
    await expect(
      t.prisma.inTransaction(async (tx) => {
        await ledger().post(tx, adjustment(capital('7.00'), key), SYSTEM);
        await t.app.get(OutboxService).add(tx, {
          aggregateType: 'ledger_test',
          aggregateId: key,
          eventType: 'ledger_test.posted',
          payload: {},
        });
        throw new Error('obligation update conflict');
      }),
    ).rejects.toThrow('obligation update conflict');
    expect(await t.prisma.ledgerTransaction.count({ where: { idempotencyKey: `recon-adjust:${key}` } })).toBe(
      0,
    );
    expect(await balance(PlatformAccount.PROVIDER_FEES)).toBe(before);
    expect(await t.prisma.outboxEvent.count({ where: { aggregateId: key } })).toBe(0);
  });
});

// ====================================================================== LED-03

describe('LED-03 duplicate financial event', () => {
  it('returns the original journal; different lines under the same key conflict', async () => {
    const key = randomUUID();
    const first = await post(adjustment(capital('3.00'), key));
    const before = await balance(PlatformAccount.PROVIDER_FEES);
    const again = await post(adjustment(capital('3.00'), key));
    expect(again.id).toBe(first.id);
    expect(await balance(PlatformAccount.PROVIDER_FEES)).toBe(before);
    await expect(post(adjustment(capital('4.00'), key))).rejects.toMatchObject({
      code: 'LEDGER_IDEMPOTENCY_CONFLICT',
    });
  });
});

// ====================================================================== LED-04

describe('LED-04 invalid entries', () => {
  it('the posting service rejects unbalanced, single-line, non-positive, cross-book and inactive', async () => {
    const invalid = { code: 'LEDGER_INVALID_JOURNAL' };
    await expect(
      post(adjustment([capital('1.00')[0]!, { ...capital('1.00')[1]!, amount: ETB('2.00') }])),
    ).rejects.toMatchObject(invalid);
    await expect(post(adjustment([capital('1.00')[0]!]))).rejects.toMatchObject(invalid);
    await expect(post(adjustment(capital('0.00')))).rejects.toMatchObject(invalid);
    await expect(
      post(
        adjustment([
          capital('1.00')[0]!,
          { accountCode: Accounts.trackingPool(trackingGroupId), direction: 'CREDIT', amount: ETB('1.00') },
        ]),
      ),
    ).rejects.toThrow();

    const code = `CUSTODY:EXPENSE:LED_TEST_${Date.now()}`;
    await t.prisma.inTransaction((tx) =>
      ledger().ensureAccount(tx, {
        code,
        book: 'CUSTODY',
        type: 'EXPENSE',
        normalBalance: 'DEBIT',
        ownerType: 'PLATFORM',
        ownerId: null,
        name: 'LED-04 test',
        allowNegative: false,
      }),
    );
    await t.prisma.ledgerAccount.update({ where: { code }, data: { isActive: false } });
    await expect(
      post(adjustment([{ accountCode: code, direction: 'DEBIT', amount: ETB('1.00') }, capital('1.00')[1]!])),
    ).rejects.toMatchObject(invalid);
  });

  it('the database rejects the same with raw SQL', async () => {
    const capitalCode = PlatformAccount.PLATFORM_CAPITAL;
    const feesCode = PlatformAccount.PROVIDER_FEES;
    await expect(rawJournal([{ code: feesCode, direction: 'DEBIT', amount: 100n }])).rejects.toThrow(
      /Unbalanced/,
    );
    await expect(
      rawJournal([
        { code: feesCode, direction: 'DEBIT', amount: 0n },
        { code: capitalCode, direction: 'CREDIT', amount: 0n },
      ]),
    ).rejects.toThrow(/chk_entry_amount_positive/);
    await expect(
      rawJournal([
        { code: feesCode, direction: 'DEBIT', amount: 100n },
        { code: Accounts.trackingPool(trackingGroupId), direction: 'CREDIT', amount: 100n },
      ]),
    ).rejects.toThrow(/outside its book|Unbalanced/);
  });
});

// ====================================================================== LED-05

describe('LED-05 history cannot be rewritten', () => {
  it('UPDATE/DELETE are refused by the triggers and by the runtime role', async () => {
    const posted = await post(adjustment(capital('2.00')));
    const entry = await t.prisma.ledgerEntry.findFirstOrThrow({ where: { transactionId: posted.id } });
    for (const sql of [
      `UPDATE ledger_entries SET amount = amount + 1 WHERE id = '${entry.id}'`,
      `DELETE FROM ledger_entries WHERE id = '${entry.id}'`,
      `UPDATE ledger_transactions SET description = 'x' WHERE id = '${posted.id}'`,
      `DELETE FROM ledger_transactions WHERE id = '${posted.id}'`,
    ]) {
      // As the schema owner: the append-only trigger.
      await expect(t.prisma.$executeRawUnsafe(sql)).rejects.toThrow(/append-only/);
      // As the runtime role: no privilege at all.
      await expect(
        t.prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe('SET LOCAL ROLE ekub_runtime');
          await tx.$executeRawUnsafe(sql);
        }),
      ).rejects.toThrow(/permission denied/);
    }
    await expect(
      t.prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SET LOCAL ROLE ekub_runtime');
        await tx.$executeRawUnsafe('TRUNCATE audit_logs');
      }),
    ).rejects.toThrow(/permission denied/);
    // The runtime role can still read and append.
    const n = await t.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL ROLE ekub_runtime');
      return tx.$queryRawUnsafe<Array<{ n: bigint }>>('SELECT count(*) AS n FROM ledger_entries');
    });
    expect(Number(n[0]!.n)).toBeGreaterThan(0);
  });
});

// ====================================================================== LED-06

describe('LED-06 pool overdraw', () => {
  it('the service and the non-negative trigger both refuse', async () => {
    const pool = Accounts.custodyPool(groupId);
    expect(await balance(pool)).toBe(0n);
    await expect(
      post(payoutReserved({ payoutId: randomUUID(), provider: 'SANDBOX', groupId, amount: ETB('1.00') })),
    ).rejects.toMatchObject({ code: 'LEDGER_INSUFFICIENT_BALANCE' });
    // The projection row exists once the pool has been posted to.
    await post(
      contributionReceived({ paymentId: randomUUID(), provider: 'SANDBOX', groupId, amount: ETB('1.00') }),
    );
    const account = await t.prisma.ledgerAccount.findUniqueOrThrow({ where: { code: pool } });
    await expect(
      t.prisma.$executeRawUnsafe(
        `UPDATE ledger_account_balances SET balance = -1 WHERE account_id = '${account.id}'`,
      ),
    ).rejects.toThrow(/would go negative/);
  });
});

// ====================================================================== LED-07

describe('LED-07 integrity job detects injected drift', () => {
  it('raises a critical risk event and pauses payouts', async () => {
    const staff = await createStaff(t, 'FINANCE_APPROVER');
    const flags = t.app.get(SystemFlags);
    await post(adjustment(capital('5.00')));
    const account = await t.prisma.ledgerAccount.findUniqueOrThrow({
      where: { code: PlatformAccount.PROVIDER_FEES },
    });
    const row = await t.prisma.ledgerAccountBalance.findUniqueOrThrow({ where: { accountId: account.id } });
    await t.prisma.ledgerAccountBalance.update({
      where: { accountId: account.id },
      data: { balance: row.balance + 1n },
    });
    try {
      const report = await t.app.get(LedgerIntegrityService).run();
      expect(report.ok).toBe(false);
      expect(
        report.findings.some((f) => f.subject === PlatformAccount.PROVIDER_FEES || f.subject === account.id),
      ).toBe(true);
      const risk = await t.prisma.riskEvent.findFirst({
        where: { type: 'LEDGER_PROJECTION_DRIFT' },
        orderBy: { createdAt: 'desc' },
      });
      expect(risk?.severity).toBe('CRITICAL');
      expect((await flags.payoutsPaused()).paused).toBe(true);
    } finally {
      await t.prisma.ledgerAccountBalance.update({
        where: { accountId: account.id },
        data: { balance: row.balance },
      });
      await flags.resumePayouts(t.prisma, staff.userId);
    }
  });
});

// ====================================================================== LED-08

describe('LED-08 concurrency on one pool', () => {
  it('200 concurrent settlements and reservations: exact balances, no deadlocks', async () => {
    const pool = Accounts.custodyPool(groupId);
    const clearing = Accounts.providerClearing('SANDBOX');
    const inTransit = Accounts.payoutsInTransit('SANDBOX');
    const start = {
      pool: await balance(pool),
      clearing: await balance(clearing),
      inTransit: await balance(inTransit),
    };
    const one = ETB('1.00');
    const credit = () =>
      contributionReceived({
        paymentId: randomUUID(),
        provider: 'SANDBOX',
        groupId,
        amount: one,
        fee: Money.zero(),
      });
    for (let i = 0; i < 50; i++) await post(credit()); // float so reservations never overdraw

    const ops: Array<() => Promise<unknown>> = [];
    for (let i = 0; i < 200; i++) {
      ops.push(
        i % 4 === 3
          ? () => post(payoutReserved({ payoutId: randomUUID(), provider: 'SANDBOX', groupId, amount: one }))
          : () => post(credit()),
      );
    }
    let next = 0;
    const errors: unknown[] = [];
    const worker = async () => {
      while (next < ops.length) {
        const op = ops[next++]!;
        try {
          await op();
        } catch (err) {
          errors.push(err);
        }
      }
    };
    await Promise.all(Array.from({ length: 20 }, worker));
    expect(errors).toEqual([]);

    // 50 + 150 credits − 50 reservations, all in santim.
    expect((await balance(pool)) - start.pool).toBe(15_000n);
    expect((await balance(clearing)) - start.clearing).toBe(20_000n);
    expect((await balance(inTransit)) - start.inTransit).toBe(5_000n);
    // The projection equals the balance recomputed from entries.
    for (const code of [pool, clearing, inTransit]) {
      expect((await ledger().balance(code, { asOf: new Date(Date.now() + 1000) })).santim).toBe(
        await balance(code),
      );
    }
  });
});
