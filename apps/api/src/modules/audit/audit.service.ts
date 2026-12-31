import { Injectable } from '@nestjs/common';
import { ActorType, Prisma } from '@prisma/client';
import { PrismaService, Tx } from '../../common/persistence/prisma.service';
import { canonicalJson, sha256Hex } from '../../common/security/crypto';

export interface AuditEntry {
  actorType: ActorType;
  actorId?: string | null;
  actorRoles?: string[];
  action: string; // e.g. "auth.login"
  resourceType: string;
  resourceId?: string | null;
  groupId?: string | null;
  outcome: 'SUCCESS' | 'DENIED' | 'FAILED';
  reason?: string | null;
  /** Already-redacted before/after diff. Never pass secrets or raw PII. */
  changes?: Record<string, unknown> | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const GENESIS = '0'.repeat(64);
// Arbitrary constant identifying the audit-chain advisory lock.
const AUDIT_CHAIN_LOCK = 7_428_001;

/**
 * Append-only, hash-chained audit log: hash = SHA-256(prevHash || canonical(record)).
 * Writes are serialised by a transaction-scoped advisory lock and the one-row chain head, so the
 * chain stays linear.
 * Throughput limit is acceptable at launch; batch sealing is the planned scale path.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Records inside the caller's transaction (commits/rolls back with the change). */
  async record(tx: Tx, entry: AuditEntry): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK})`;
    // After the lock a READ COMMITTED transaction reads the newest head. A SERIALIZABLE one (Ekub
    // activation) reads its snapshot, which can be older; the head update below then fails with a
    // serialization error and the caller retries, instead of the chain forking.
    const head = await tx.auditChainHead.findUnique({ where: { id: 1 } });
    const prevHash = head?.hash ?? GENESIS;
    const occurredAt = new Date();
    const record = {
      occurredAt: occurredAt.toISOString(),
      actorType: entry.actorType,
      actorId: entry.actorId ?? null,
      actorRoles: entry.actorRoles ?? [],
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId ?? null,
      groupId: entry.groupId ?? null,
      outcome: entry.outcome,
      reason: entry.reason ?? null,
      changes: entry.changes ?? null,
      requestId: entry.requestId ?? null,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ?? null,
    };
    const hash = sha256Hex(prevHash + canonicalJson(record));
    await tx.auditLog.create({
      data: {
        ...record,
        occurredAt,
        changes: (record.changes ?? undefined) as Prisma.InputJsonValue | undefined,
        prevHash,
        hash,
      },
    });
    if (head) await tx.auditChainHead.update({ where: { id: 1 }, data: { hash } });
    else await tx.auditChainHead.create({ data: { id: 1, hash } });
  }

  /** Records in its own transaction (e.g. denied attempts where nothing else is written). */
  recordStandalone(entry: AuditEntry): Promise<void> {
    return this.prisma.inTransaction((tx) => this.record(tx, entry));
  }

  /** Recomputes the chain; returns the id of the first broken link or null. */
  async verifyChain(): Promise<bigint | null> {
    let prev = GENESIS;
    let cursor: bigint | undefined;
    for (;;) {
      const rows = await this.prisma.auditLog.findMany({
        where: cursor === undefined ? {} : { id: { gt: cursor } },
        orderBy: { id: 'asc' },
        take: 1000,
      });
      if (rows.length === 0) return null;
      for (const r of rows) {
        const record = {
          occurredAt: r.occurredAt.toISOString(),
          actorType: r.actorType,
          actorId: r.actorId,
          actorRoles: r.actorRoles,
          action: r.action,
          resourceType: r.resourceType,
          resourceId: r.resourceId,
          groupId: r.groupId,
          outcome: r.outcome,
          reason: r.reason,
          changes: r.changes ?? null,
          requestId: r.requestId,
          ipAddress: r.ipAddress,
          userAgent: r.userAgent,
        };
        if (r.prevHash !== prev || r.hash !== sha256Hex(prev + canonicalJson(record))) return r.id;
        prev = r.hash;
        cursor = r.id;
      }
    }
  }
}
