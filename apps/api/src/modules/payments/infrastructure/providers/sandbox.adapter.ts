import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { AppConfigService } from '../../../../config/config.service';
import { REDIS_CACHE } from '../../../../common/redis/redis.module';
import { hmacSha256Hex, safeEqualHex } from '../../../../common/security/crypto';
import {
  CollectionInitiated,
  CollectionRequest,
  DisbursementInitiated,
  DisbursementRequest,
  ParsedWebhook,
  PaymentProviderAdapter,
  ProviderOperation,
  ProviderRefs,
  ProviderRejectedError,
  ProviderStatus,
  ProviderStatusResult,
  ProviderUnknownOutcomeError,
  RawWebhook,
  RefundRequest,
  StatementLine,
} from './provider.port';

/**
 * Deterministic behaviours (docs/09 §7), chosen by the amount's santim suffix or programmed
 * explicitly for the next operation (tests, demos):
 *
 * | suffix | behaviour                                                                  |
 * |--------|----------------------------------------------------------------------------|
 * | .01    | FAIL: provider confirms failure                                            |
 * | .02    | DELAYED: first status query PENDING, then SUCCEEDED (initiation times out) |
 * | .03    | DUPLICATE_WEBHOOKS: the same signed webhook is delivered twice             |
 * | .04    | AMOUNT_MISMATCH: provider reports 1.00 ETB less                            |
 * | .05    | NEVER: stays PENDING (expiry path)                                         |
 * | .06    | REJECT: initiation refused outright                                        |
 * | .07    | WEBHOOK_LIES: webhook claims SUCCEEDED, status query says PENDING          |
 * | other  | SUCCEED                                                                    |
 */
export type SandboxBehaviour =
  | 'SUCCEED'
  | 'FAIL'
  | 'DELAYED'
  | 'DUPLICATE_WEBHOOKS'
  | 'AMOUNT_MISMATCH'
  | 'NEVER'
  | 'REJECT'
  | 'WEBHOOK_LIES';

const BY_SUFFIX: Record<string, SandboxBehaviour> = {
  '1': 'FAIL',
  '2': 'DELAYED',
  '3': 'DUPLICATE_WEBHOOKS',
  '4': 'AMOUNT_MISMATCH',
  '5': 'NEVER',
  '6': 'REJECT',
  '7': 'WEBHOOK_LIES',
};

interface SandboxTxn {
  reference: string;
  providerReference: string;
  operation: ProviderOperation;
  amountSantim: string;
  behaviour: SandboxBehaviour;
  status: ProviderStatus;
  queries: number;
  createdAt: string;
  occurredAt: string | null;
  feeSantim: string;
  hiddenFromStatement: boolean;
  statementAmountSantim: string | null;
}

const KEY = (reference: string) => `sandbox:txn:${reference}`;
const INDEX = 'sandbox:index';
const PROGRAM = (op: ProviderOperation) => `sandbox:program:${op}`;
const EXTRA_LINES = 'sandbox:statement-extra';
const TTL_SECONDS = 14 * 86_400;

export const SANDBOX_CODE = 'SANDBOX';
export const SANDBOX_HEADERS = {
  signature: 'x-sandbox-signature',
  timestamp: 'x-sandbox-timestamp',
  eventId: 'x-sandbox-event-id',
} as const;

/** Non-production provider implementing the full port. Signs webhooks like a real provider. */
@Injectable()
export class SandboxPaymentAdapter implements PaymentProviderAdapter {
  readonly code = SANDBOX_CODE;
  readonly capabilities = {
    collection: true,
    disbursement: true,
    refund: true,
    statusQuery: true,
    statementApi: true,
    pushPrompt: true,
    redirectCheckout: false,
  };

  constructor(
    @Inject(REDIS_CACHE) private readonly redis: Redis,
    private readonly config: AppConfigService,
  ) {}

  // ---------------------------------------------------------------- port

  async initiateCollection(req: CollectionRequest): Promise<CollectionInitiated> {
    const txn = await this.create('COLLECTION', req.reference, req.amountSantim);
    if (txn.behaviour === 'REJECT')
      throw new ProviderRejectedError('SANDBOX_REJECTED', 'Sandbox refused the request');
    if (txn.behaviour === 'DELAYED') throw new ProviderUnknownOutcomeError('Sandbox initiation timed out');
    return {
      providerReference: txn.providerReference,
      nextAction: { type: 'USSD_PUSH', instructions: 'Approve the payment prompt on your phone (sandbox).' },
    };
  }

  queryCollection(ref: ProviderRefs): Promise<ProviderStatusResult> {
    return this.query(ref);
  }

  async initiateDisbursement(req: DisbursementRequest): Promise<DisbursementInitiated> {
    const txn = await this.create('DISBURSEMENT', req.reference, req.amountSantim);
    if (txn.behaviour === 'REJECT')
      throw new ProviderRejectedError('SANDBOX_REJECTED', 'Sandbox refused the disbursement');
    if (txn.behaviour === 'DELAYED') throw new ProviderUnknownOutcomeError('Sandbox disbursement timed out');
    return { providerReference: txn.providerReference };
  }

  queryDisbursement(ref: ProviderRefs): Promise<ProviderStatusResult> {
    return this.query(ref);
  }

  async refund(req: RefundRequest): Promise<DisbursementInitiated> {
    const txn = await this.create('REFUND', req.reference, req.amountSantim);
    if (txn.behaviour === 'REJECT')
      throw new ProviderRejectedError('SANDBOX_REJECTED', 'Sandbox refused the refund');
    return { providerReference: txn.providerReference };
  }

  queryRefund(ref: ProviderRefs): Promise<ProviderStatusResult> {
    return this.query(ref);
  }

  async parseWebhook(raw: RawWebhook): Promise<ParsedWebhook> {
    const signature = raw.headers[SANDBOX_HEADERS.signature];
    const timestamp = raw.headers[SANDBOX_HEADERS.timestamp];
    if (!signature || !timestamp || !/^\d{1,12}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature)) {
      return { authentic: false, reason: 'SIGNATURE_INVALID' };
    }
    const expected = hmacSha256Hex(this.signingKey(), `${timestamp}.${raw.body.toString('utf8')}`);
    if (!safeEqualHex(signature, expected)) return { authentic: false, reason: 'SIGNATURE_INVALID' };
    const tolerance = this.config.get('WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS');
    if (Math.abs(raw.receivedAt.getTime() / 1000 - Number(timestamp)) > tolerance) {
      return { authentic: false, reason: 'STALE_TIMESTAMP' };
    }
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw.body.toString('utf8')) as Record<string, unknown>;
    } catch {
      return { authentic: false, reason: 'MALFORMED' };
    }
    const type = String(body.type ?? '');
    const operation: ProviderOperation | 'IGNORED' =
      type === 'collection.updated'
        ? 'COLLECTION'
        : type === 'disbursement.updated'
          ? 'DISBURSEMENT'
          : type === 'refund.updated'
            ? 'REFUND'
            : 'IGNORED';
    const status = String(body.status ?? 'UNKNOWN') as ProviderStatus;
    const amount =
      typeof body.amount === 'string' && /^\d{1,15}$/.test(body.amount) ? BigInt(body.amount) : undefined;
    return {
      authentic: true,
      eventId: typeof body.eventId === 'string' ? body.eventId : null,
      operation,
      refs:
        typeof body.reference === 'string'
          ? {
              reference: body.reference,
              providerReference: typeof body.providerReference === 'string' ? body.providerReference : null,
            }
          : null,
      claimedStatus: ['PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'REVERSED'].includes(status)
        ? status
        : 'UNKNOWN',
      amountSantim: amount,
      currency: typeof body.currency === 'string' ? body.currency : undefined,
    };
  }

  async fetchStatement(period: { start: Date; end: Date }): Promise<StatementLine[]> {
    const refs = await this.redis.zrangebyscore(INDEX, period.start.getTime(), period.end.getTime());
    const lines: StatementLine[] = [];
    for (const ref of refs) {
      const txn = await this.load(ref);
      if (!txn || txn.hiddenFromStatement || txn.status !== 'SUCCEEDED') continue;
      lines.push({
        providerReference: txn.providerReference,
        reference: txn.reference,
        operation: txn.operation,
        amountSantim: BigInt(txn.statementAmountSantim ?? this.reportedAmount(txn).toString()),
        feeSantim: BigInt(txn.feeSantim),
        status: 'SUCCEEDED',
        occurredAt: new Date(txn.occurredAt ?? txn.createdAt),
      });
    }
    for (const raw of await this.redis.lrange(EXTRA_LINES, 0, -1)) {
      const l = JSON.parse(raw) as Omit<StatementLine, 'amountSantim' | 'feeSantim' | 'occurredAt'> & {
        amountSantim: string;
        feeSantim: string;
        occurredAt: string;
      };
      const at = new Date(l.occurredAt);
      if (at >= period.start && at <= period.end) {
        lines.push({
          ...l,
          amountSantim: BigInt(l.amountSantim),
          feeSantim: BigInt(l.feeSantim),
          occurredAt: at,
        });
      }
    }
    return lines;
  }

  // ---------------------------------------------------------------- test and demo controls

  /** The behaviour of the next operation of this kind, overriding the amount suffix. */
  async programNext(operation: ProviderOperation, behaviour: SandboxBehaviour): Promise<void> {
    await this.redis.rpush(PROGRAM(operation), behaviour);
    await this.redis.expire(PROGRAM(operation), 3600);
  }

  /** Simulates the provider changing its mind later (late success, reversal, failure). */
  async setStatus(reference: string, status: ProviderStatus): Promise<void> {
    const txn = await this.mustLoad(reference);
    txn.status = status;
    txn.occurredAt = new Date().toISOString();
    if (status === 'SUCCEEDED' && (txn.behaviour === 'NEVER' || txn.behaviour === 'WEBHOOK_LIES'))
      txn.behaviour = 'SUCCEED';
    await this.save(txn);
  }

  async statementFee(reference: string, feeSantim: bigint): Promise<void> {
    const txn = await this.mustLoad(reference);
    txn.feeSantim = feeSantim.toString();
    await this.save(txn);
  }

  async hideFromStatement(reference: string): Promise<void> {
    const txn = await this.mustLoad(reference);
    txn.hiddenFromStatement = true;
    await this.save(txn);
  }

  async statementAmount(reference: string, amountSantim: bigint): Promise<void> {
    const txn = await this.mustLoad(reference);
    txn.statementAmountSantim = amountSantim.toString();
    await this.save(txn);
  }

  /** A provider-side credit we have no record of (MISSING_INTERNAL). */
  async addStatementLine(line: StatementLine): Promise<void> {
    await this.redis.rpush(
      EXTRA_LINES,
      JSON.stringify({
        ...line,
        amountSantim: line.amountSantim.toString(),
        feeSantim: line.feeSantim.toString(),
        occurredAt: line.occurredAt.toISOString(),
      }),
    );
    await this.redis.expire(EXTRA_LINES, TTL_SECONDS);
  }

  /** Signed webhook deliveries for a transaction, exactly as the provider would send them. */
  async webhooksFor(
    reference: string,
    opts: { claimedStatus?: ProviderStatus; timestamp?: number; eventId?: string } = {},
  ): Promise<Array<{ body: string; headers: Record<string, string> }>> {
    const txn = await this.mustLoad(reference);
    const claimed =
      opts.claimedStatus ??
      (txn.behaviour === 'WEBHOOK_LIES'
        ? 'SUCCEEDED'
        : txn.status === 'PENDING'
          ? this.settledStatus(txn)
          : txn.status);
    const delivery = this.sign(
      {
        eventId: opts.eventId ?? `evt_${randomUUID()}`,
        type: `${txn.operation.toLowerCase()}.updated`,
        reference: txn.reference,
        providerReference: txn.providerReference,
        status: claimed,
        amount: this.reportedAmount(txn).toString(),
        currency: 'ETB',
      },
      opts.timestamp,
    );
    return txn.behaviour === 'DUPLICATE_WEBHOOKS' ? [delivery, delivery] : [delivery];
  }

  /** Signs an arbitrary payload (used to build forged or replayed deliveries in tests). */
  sign(
    payload: Record<string, unknown>,
    timestamp = Math.floor(Date.now() / 1000),
  ): { body: string; headers: Record<string, string> } {
    const body = JSON.stringify(payload);
    return {
      body,
      headers: {
        'content-type': 'application/json',
        [SANDBOX_HEADERS.timestamp]: String(timestamp),
        [SANDBOX_HEADERS.signature]: hmacSha256Hex(this.signingKey(), `${timestamp}.${body}`),
        [SANDBOX_HEADERS.eventId]: String(payload.eventId ?? ''),
      },
    };
  }

  // ---------------------------------------------------------------- internals

  private signingKey(): string {
    return hmacSha256Hex(this.config.hmacPepper, 'sandbox-webhook-signing-v1');
  }

  private async create(
    operation: ProviderOperation,
    reference: string,
    amountSantim: bigint,
  ): Promise<SandboxTxn> {
    const existing = await this.load(reference);
    if (existing) return existing; // our reference is the provider-side idempotency key
    const programmed = (await this.redis.lpop(PROGRAM(operation))) as SandboxBehaviour | null;
    const suffix = String(amountSantim % 100n);
    const behaviour = programmed ?? BY_SUFFIX[suffix] ?? 'SUCCEED';
    const now = new Date();
    const txn: SandboxTxn = {
      reference,
      providerReference: `SBX-${randomUUID()}`,
      operation,
      amountSantim: amountSantim.toString(),
      behaviour,
      status: 'PENDING',
      queries: 0,
      createdAt: now.toISOString(),
      occurredAt: null,
      feeSantim: '0',
      hiddenFromStatement: false,
      statementAmountSantim: null,
    };
    await this.save(txn);
    await this.redis.zadd(INDEX, now.getTime(), reference);
    return txn;
  }

  private async query(ref: ProviderRefs): Promise<ProviderStatusResult> {
    const txn = await this.load(ref.reference);
    if (!txn) return { status: 'UNKNOWN', rawStatus: 'NOT_FOUND' };
    txn.queries += 1;
    if (txn.status === 'PENDING') {
      const settled = this.settledStatus(txn);
      if (settled !== 'PENDING') {
        txn.status = settled;
        txn.occurredAt = new Date().toISOString();
      }
    }
    await this.save(txn);
    return {
      status: txn.status,
      providerReference: txn.providerReference,
      amountSantim: this.reportedAmount(txn),
      currency: 'ETB',
      rawStatus: `SBX_${txn.status}`,
      occurredAt: txn.occurredAt ? new Date(txn.occurredAt) : undefined,
    };
  }

  /** What a pending transaction resolves to on this query. */
  private settledStatus(txn: SandboxTxn): ProviderStatus {
    switch (txn.behaviour) {
      case 'FAIL':
        return 'FAILED';
      case 'NEVER':
      case 'WEBHOOK_LIES':
        return 'PENDING';
      case 'DELAYED':
        return txn.queries <= 1 ? 'PENDING' : 'SUCCEEDED';
      case 'REJECT':
        return 'FAILED';
      default:
        return 'SUCCEEDED';
    }
  }

  private reportedAmount(txn: SandboxTxn): bigint {
    const amount = BigInt(txn.amountSantim);
    return txn.behaviour === 'AMOUNT_MISMATCH' ? amount - 100n : amount;
  }

  private async load(reference: string): Promise<SandboxTxn | null> {
    const raw = await this.redis.get(KEY(reference));
    return raw ? (JSON.parse(raw) as SandboxTxn) : null;
  }

  private async mustLoad(reference: string): Promise<SandboxTxn> {
    const txn = await this.load(reference);
    if (!txn) throw new Error(`sandbox has no transaction ${reference}`);
    return txn;
  }

  private async save(txn: SandboxTxn): Promise<void> {
    await this.redis.set(KEY(txn.reference), JSON.stringify(txn), 'EX', TTL_SECONDS);
  }
}
