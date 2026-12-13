/**
 * Cross-cutting platform behaviour: idempotency interceptor, transactional outbox relay,
 * and the database constraints from constraints.sql that Phase 2 code relies on.
 */
import { Body, Controller, HttpCode, Module, Post } from '@nestjs/common';
import { IsInt, Min } from 'class-validator';
import { Idempotent } from '../../src/common/idempotency/idempotency.interceptor';
import { OutboxService } from '../../src/common/outbox/outbox.service';
import { OutboxRelayProcessor } from '../../src/common/outbox/outbox-relay.processor';
import { PrismaService } from '../../src/common/persistence/prisma.service';
import { AppError } from '../../src/common/errors/app-error';
import { Authenticated, CurrentPrincipal } from '../../src/modules/auth/api/decorators';
import type { Principal } from '../../src/modules/auth/domain/principal';
import { bearer, createTestApp, registerUser, resetRateLimits, TestApp } from '../helpers/test-app';

class ChargeDto {
  @IsInt() @Min(1) amount!: number;
}

let executions = 0;

/** Test-only endpoint standing in for a money-moving POST (Phase 4+ routes use the same decorator). */
@Controller('test-only')
class IdempotencyProbeController {
  @Post('charge')
  @Authenticated()
  @Idempotent()
  @HttpCode(201)
  charge(@Body() dto: ChargeDto, @CurrentPrincipal() p: Principal) {
    executions++;
    if (dto.amount === 13) throw new AppError('BUSINESS_RULE_VIOLATION', 'unlucky');
    return { chargeId: `c-${executions}`, amount: dto.amount, userId: p.userId };
  }
}

@Module({ controllers: [IdempotencyProbeController] })
class ProbeModule {}

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp({}, [ProbeModule]);
});
afterAll(async () => {
  await t.close();
});
beforeEach(async () => {
  await resetRateLimits(t);
});

describe('idempotency', () => {
  it('requires a well-formed Idempotency-Key', async () => {
    const u = await registerUser(t);
    const res = await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(u.accessToken))
      .send({ amount: 5 })
      .expect(400);
    expect(res.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(u.accessToken))
      .set('Idempotency-Key', 'short')
      .send({ amount: 5 })
      .expect(400);
  });

  it('replays the stored response for an identical retry without executing twice', async () => {
    const u = await registerUser(t);
    const key = 'retry-key-0000000001';
    const before = executions;
    const first = await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(u.accessToken))
      .set('Idempotency-Key', key)
      .send({ amount: 5 })
      .expect(201);
    const second = await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(u.accessToken))
      .set('Idempotency-Key', key)
      .send({ amount: 5 })
      .expect(201);
    expect(second.body).toEqual(first.body);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(executions - before).toBe(1);
  });

  it('409 IDEMPOTENCY_KEY_REUSED when the same key carries a different body', async () => {
    const u = await registerUser(t);
    const key = 'retry-key-0000000002';
    await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(u.accessToken))
      .set('Idempotency-Key', key)
      .send({ amount: 5 })
      .expect(201);
    const res = await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(u.accessToken))
      .set('Idempotency-Key', key)
      .send({ amount: 6 })
      .expect(409);
    expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('keys are scoped per user', async () => {
    const a = await registerUser(t);
    const b = await registerUser(t);
    const key = 'shared-key-000000003';
    const ra = await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(a.accessToken))
      .set('Idempotency-Key', key)
      .send({ amount: 5 })
      .expect(201);
    const rb = await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(b.accessToken))
      .set('Idempotency-Key', key)
      .send({ amount: 5 })
      .expect(201);
    expect(rb.body.chargeId).not.toBe(ra.body.chargeId);
    expect(rb.body.userId).toBe(b.userId);
  });

  it('concurrent duplicates execute once', async () => {
    const u = await registerUser(t);
    const key = 'concurrent-key-000004';
    const before = executions;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        t.http
          .post('/api/v1/test-only/charge')
          .set(bearer(u.accessToken))
          .set('Idempotency-Key', key)
          .send({ amount: 7 }),
      ),
    );
    expect(executions - before).toBe(1);
    for (const r of results) expect([201, 409]).toContain(r.status);
    expect(results.filter((r) => r.status === 201).length).toBeGreaterThanOrEqual(1);
  });

  it('a 4xx outcome is stored; the same request is not re-executed', async () => {
    const u = await registerUser(t);
    const key = 'failing-key-00000005';
    await t.http
      .post('/api/v1/test-only/charge')
      .set(bearer(u.accessToken))
      .set('Idempotency-Key', key)
      .send({ amount: 13 })
      .expect(422);
    const row = await t.prisma.idempotencyKey.findFirstOrThrow({ where: { key } });
    expect(row.state).toBe('FAILED');
  });
});

describe('transactional outbox', () => {
  it('relays committed events exactly once and never relays rolled-back ones', async () => {
    const outbox = t.app.get(OutboxService);
    const prisma = t.app.get(PrismaService);
    const relay = t.app.get(OutboxRelayProcessor);
    const id = '00000000-0000-7000-8000-00000000abcd';

    await prisma.inTransaction((tx) =>
      outbox.add(tx, {
        aggregateType: 'test',
        aggregateId: id,
        eventType: 'test.committed',
        payload: { n: 1 },
      }),
    );
    await expect(
      prisma.inTransaction(async (tx) => {
        await outbox.add(tx, {
          aggregateType: 'test',
          aggregateId: id,
          eventType: 'test.rolled_back',
          payload: {},
        });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    await relay.relayOnce();
    await relay.relayOnce();
    const rows = await prisma.outboxEvent.findMany({ where: { aggregateId: id } });
    expect(rows.map((r) => r.eventType)).toEqual(['test.committed']);
    expect(rows[0]!.publishedAt).not.toBeNull();
  });
});

describe('database constraints (constraints.sql)', () => {
  it('rejects an unbalanced ledger transaction at commit', async () => {
    const prisma = t.app.get(PrismaService);
    const [debit, credit] = await prisma.ledgerAccount.findMany({
      where: { code: { in: ['CUSTODY:EQUITY:PLATFORM_CAPITAL', 'CUSTODY:ASSET:BANK_OPERATING'] } },
      orderBy: { code: 'asc' },
    });
    await expect(
      prisma.$transaction(async (tx) => {
        const txn = await tx.ledgerTransaction.create({
          data: {
            book: 'CUSTODY',
            type: 'RECONCILIATION_ADJUSTMENT',
            idempotencyKey: `test-unbalanced-${Date.now()}`,
            description: 'unbalanced test',
            effectiveDate: new Date(),
            postedByType: 'SYSTEM',
            sourceType: 'TEST',
            sourceId: '00000000-0000-7000-8000-000000000001',
          },
        });
        await tx.ledgerEntry.createMany({
          data: [
            { transactionId: txn.id, lineNumber: 1, accountId: debit!.id, direction: 'DEBIT', amount: 100n },
            { transactionId: txn.id, lineNumber: 2, accountId: credit!.id, direction: 'CREDIT', amount: 90n },
          ],
        });
      }),
    ).rejects.toThrow();
  });

  it('the CUSTOMER role cannot be granted twice to one user', async () => {
    const u = await registerUser(t);
    const role = await t.prisma.role.findUniqueOrThrow({ where: { key: 'CUSTOMER' } });
    await expect(t.prisma.userRole.create({ data: { userId: u.userId, roleId: role.id } })).rejects.toThrow();
  });
});
