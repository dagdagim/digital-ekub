/**
 * Payment provider port (docs/09 §2). Adapters translate between a provider's API and these
 * types; they hold no business rules. `PaymentsService` owns state, idempotency and the ledger.
 */
export type ProviderStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED' | 'REVERSED' | 'UNKNOWN';
export type ProviderOperation = 'COLLECTION' | 'DISBURSEMENT' | 'REFUND';

export interface ProviderCapabilities {
  collection: boolean;
  disbursement: boolean;
  refund: boolean;
  statusQuery: boolean;
  statementApi: boolean;
  pushPrompt: boolean;
  redirectCheckout: boolean;
}

export interface CollectionRequest {
  /** Our merchant reference; also the provider-side idempotency key (onboarding requirement). */
  reference: string;
  amountSantim: bigint;
  currency: 'ETB';
  payerMsisdn?: string;
  description: string;
  returnUrl?: string;
  expiresAt: Date;
}

export interface NextAction {
  type: 'REDIRECT' | 'USSD_PUSH' | 'APP_SWITCH';
  url?: string;
  instructions: string;
}

export interface CollectionInitiated {
  providerReference?: string;
  nextAction: NextAction;
}

export interface DisbursementRequest {
  reference: string;
  amountSantim: bigint;
  currency: 'ETB';
  /** Decrypted in memory for the call only; never logged. */
  recipient: { accountIdentifier: string; accountHolderName: string; providerCode: string };
  description: string;
}

export interface DisbursementInitiated {
  providerReference?: string;
}

export interface RefundRequest {
  reference: string;
  originalReference: string;
  originalProviderReference?: string | null;
  amountSantim: bigint;
  currency: 'ETB';
}

export interface ProviderRefs {
  reference: string;
  providerReference?: string | null;
}

export interface ProviderStatusResult {
  status: ProviderStatus;
  providerReference?: string;
  amountSantim?: bigint;
  currency?: string;
  /** The provider's own status string, kept as evidence. */
  rawStatus: string;
  occurredAt?: Date;
}

export interface RawWebhook {
  body: Buffer;
  headers: Record<string, string | undefined>;
  receivedAt: Date;
}

export type ParsedWebhook =
  | { authentic: false; reason: 'SIGNATURE_INVALID' | 'STALE_TIMESTAMP' | 'MALFORMED' }
  | {
      authentic: true;
      eventId: string | null;
      operation: ProviderOperation | 'IGNORED';
      refs: ProviderRefs | null;
      claimedStatus: ProviderStatus;
      amountSantim?: bigint;
      currency?: string;
    };

export interface StatementLine {
  providerReference: string;
  /** Our reference when the provider echoes it. */
  reference?: string;
  operation: ProviderOperation;
  amountSantim: bigint;
  feeSantim: bigint;
  status: ProviderStatus;
  occurredAt: Date;
}

export interface PaymentProviderAdapter {
  readonly code: string;
  readonly capabilities: ProviderCapabilities;

  initiateCollection(req: CollectionRequest): Promise<CollectionInitiated>;
  queryCollection(ref: ProviderRefs): Promise<ProviderStatusResult>;

  initiateDisbursement(req: DisbursementRequest): Promise<DisbursementInitiated>;
  queryDisbursement(ref: ProviderRefs): Promise<ProviderStatusResult>;

  refund?(req: RefundRequest): Promise<DisbursementInitiated>;
  queryRefund?(ref: ProviderRefs): Promise<ProviderStatusResult>;

  /** Verifies authenticity, then parses. Never throws on unknown event types (returns IGNORED). */
  parseWebhook(raw: RawWebhook): Promise<ParsedWebhook>;

  fetchStatement?(period: { start: Date; end: Date }): Promise<StatementLine[]>;
}

/** The provider definitively refused the request: nothing was or will be moved. */
export class ProviderRejectedError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ProviderRejectedError';
  }
}

/** The outcome is unknown (timeout, 5xx, connection reset). Never treat this as a failure. */
export class ProviderUnknownOutcomeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderUnknownOutcomeError';
  }
}

/** The provider could not be reached before anything was sent (circuit open, DNS, refused). */
export class ProviderUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderUnavailableError';
  }
}
