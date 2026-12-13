import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Tx } from '../persistence/prisma.service';

export interface DomainEvent<T extends Record<string, unknown> = Record<string, unknown>> {
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: T;
}

/**
 * Transactional outbox: events are written in the same transaction as the state
 * change they describe, then relayed to queues by OutboxRelayProcessor.
 * Payloads must not contain secrets (OTP codes, tokens) — identifiers only.
 */
@Injectable()
export class OutboxService {
  async add(tx: Tx, event: DomainEvent): Promise<void> {
    await tx.outboxEvent.create({
      data: {
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        eventType: event.eventType,
        payload: event.payload as Prisma.InputJsonValue,
      },
    });
  }
}
