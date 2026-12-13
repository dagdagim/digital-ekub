import { Injectable, OnModuleInit } from '@nestjs/common';
import type { PaymentProvider } from '@prisma/client';
import { AppConfigService } from '../../../../config/config.service';
import { AppError } from '../../../../common/errors/app-error';
import { PrismaService, Tx } from '../../../../common/persistence/prisma.service';
import { PaymentProviderAdapter, ProviderRejectedError, ProviderUnavailableError } from './provider.port';
import { SANDBOX_CODE, SandboxPaymentAdapter } from './sandbox.adapter';

const WINDOW_MS = 60_000;
const MIN_CALLS = 20;
const OPEN_MS = 30_000;

/** Per-provider breaker (docs/09 §5): opens at ≥ 50% failures over ≥ 20 calls in 60 s. */
class CircuitBreaker {
  private calls: Array<{ at: number; ok: boolean }> = [];
  private openUntil = 0;

  isOpen(now = Date.now()): boolean {
    return now < this.openUntil;
  }

  record(ok: boolean, now = Date.now()): void {
    this.calls = this.calls.filter((c) => now - c.at < WINDOW_MS);
    this.calls.push({ at: now, ok });
    const failures = this.calls.filter((c) => !c.ok).length;
    if (this.calls.length >= MIN_CALLS && failures * 2 >= this.calls.length) {
      this.openUntil = now + OPEN_MS;
      this.calls = [];
    }
  }
}

export interface ActiveProvider {
  row: PaymentProvider;
  adapter: PaymentProviderAdapter;
}

/**
 * Resolves adapters (docs/09 §2): a provider is usable only if its row is enabled AND its code
 * is enabled by configuration. The sandbox can never run in production (boot guard, SEC-08).
 */
@Injectable()
export class ProviderRegistry implements OnModuleInit {
  private readonly adapters = new Map<string, PaymentProviderAdapter>();
  private readonly breakers = new Map<string, CircuitBreaker>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    sandbox: SandboxPaymentAdapter,
  ) {
    if (this.configEnabled(SANDBOX_CODE)) this.adapters.set(SANDBOX_CODE, sandbox);
  }

  onModuleInit(): void {
    if (this.config.get('NODE_ENV') === 'production' && this.adapters.has(SANDBOX_CODE)) {
      throw new Error('Refusing to start: the sandbox payment provider is registered in production');
    }
  }

  /** The adapter for a provider, or 503 PROVIDER_UNAVAILABLE. */
  async get(code: string, db: Tx | PrismaService = this.prisma): Promise<ActiveProvider> {
    const adapter = this.adapters.get(code);
    const row = adapter ? await db.paymentProvider.findUnique({ where: { code } }) : null;
    if (!adapter || !row || !row.isEnabled || this.breaker(code).isOpen()) {
      throw new AppError('PROVIDER_UNAVAILABLE', 'This payment method is not available right now', {
        providerCode: code,
      });
    }
    return { row, adapter };
  }

  /**
   * The provider that pays out to an account at `accountProviderCode` (e.g. TELEBIRR): its own
   * adapter when integrated, otherwise the sandbox outside production (it simulates every rail).
   */
  async disbursementProviderFor(
    accountProviderCode: string,
    db: Tx | PrismaService = this.prisma,
  ): Promise<ActiveProvider> {
    const code = this.adapters.has(accountProviderCode) ? accountProviderCode : SANDBOX_CODE;
    const active = await this.get(code, db);
    if (!active.row.supportsDisbursement)
      throw new AppError('PROVIDER_UNAVAILABLE', undefined, { providerCode: code });
    return active;
  }

  /** For processing provider-originated events: no breaker check (evidence must still be processed). */
  async forEvents(code: string): Promise<ActiveProvider | null> {
    const adapter = this.adapters.get(code);
    if (!adapter) return null;
    const row = await this.prisma.paymentProvider.findUnique({ where: { code } });
    return row && row.isEnabled ? { row, adapter } : null;
  }

  async byId(providerId: string): Promise<ActiveProvider | null> {
    const row = await this.prisma.paymentProvider.findUnique({ where: { id: providerId } });
    const adapter = row ? this.adapters.get(row.code) : undefined;
    return row && adapter ? { row, adapter } : null;
  }

  /** Enabled providers whose adapter can export a statement (daily reconciliation). */
  async withStatements(): Promise<ActiveProvider[]> {
    const out: ActiveProvider[] = [];
    for (const [code, adapter] of this.adapters) {
      if (!adapter.fetchStatement) continue;
      const row = await this.prisma.paymentProvider.findUnique({ where: { code } });
      if (row?.isEnabled) out.push({ row, adapter });
    }
    return out;
  }

  /** Providers a member can choose from for collections (hidden while their breaker is open). */
  async collectionOptions(): Promise<Array<{ providerCode: string; displayName: string }>> {
    const rows = await this.prisma.paymentProvider.findMany({
      where: { isEnabled: true, supportsCollection: true, code: { in: [...this.adapters.keys()] } },
      orderBy: { code: 'asc' },
    });
    return rows
      .filter((r) => !this.breaker(r.code).isOpen())
      .map((r) => ({ providerCode: r.code, displayName: r.displayName }));
  }

  /** Runs an outbound provider call, feeding the breaker. Definitive rejections are not outages. */
  async call<T>(code: string, fn: () => Promise<T>): Promise<T> {
    const breaker = this.breaker(code);
    if (breaker.isOpen()) throw new ProviderUnavailableError(`${code} circuit open`);
    try {
      const result = await fn();
      breaker.record(true);
      return result;
    } catch (err) {
      breaker.record(err instanceof ProviderRejectedError);
      throw err;
    }
  }

  private breaker(code: string): CircuitBreaker {
    let b = this.breakers.get(code);
    if (!b) {
      b = new CircuitBreaker();
      this.breakers.set(code, b);
    }
    return b;
  }

  private configEnabled(code: string): boolean {
    const listed = this.config.get('PAYMENT_PROVIDERS_ENABLED').includes(code);
    return code === SANDBOX_CODE ? listed || this.config.get('SANDBOX_PROVIDER_ENABLED') : listed;
  }
}
