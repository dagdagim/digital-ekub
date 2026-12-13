import { Injectable } from '@nestjs/common';
import type { PaymentEventSource, PaymentProvider, PaymentPurpose, PaymentTransaction } from '@prisma/client';
import { InvariantViolation } from '../../../common/errors/app-error';
import type { Tx } from '../../../common/persistence/prisma.service';
import type { ProviderStatusResult } from '../infrastructure/providers/provider.port';

export interface OutcomeContext {
  tx: Tx;
  /** The payment as it is after the transition. */
  payment: PaymentTransaction;
  provider: PaymentProvider;
  result: ProviderStatusResult | null;
  source: PaymentEventSource;
  actorId?: string | null;
}

/**
 * What a payment purpose does when provider evidence is applied. Called inside the same
 * transaction as the payment transition, after it.
 */
export interface PaymentOutcomeHandler {
  succeeded(ctx: OutcomeContext): Promise<void>;
  /** Definitive failure, expiry or rejection: release what the payment held. */
  failed(ctx: OutcomeContext, reason: 'FAILED' | 'EXPIRED' | 'REJECTED'): Promise<void>;
  /** Money arrived but went to suspense (collections) or needs review (disbursements). */
  needsReview(ctx: OutcomeContext, reason: string): Promise<void>;
  reversed(ctx: OutcomeContext): Promise<void>;
}

/** Purpose → handler, registered by the owning modules at startup (keeps payments free of them). */
@Injectable()
export class SettlementRouter {
  private readonly handlers = new Map<PaymentPurpose, PaymentOutcomeHandler>();

  register(purpose: PaymentPurpose, handler: PaymentOutcomeHandler): void {
    this.handlers.set(purpose, handler);
  }

  get(purpose: PaymentPurpose): PaymentOutcomeHandler {
    const h = this.handlers.get(purpose);
    if (!h) throw new InvariantViolation(`no payment outcome handler for ${purpose}`);
    return h;
  }
}
