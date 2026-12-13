import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { AppError } from '../../../common/errors/app-error';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { Queues } from '../../../common/queue/queues';
import { sha256Hex } from '../../../common/security/crypto';
import { FieldCipher } from '../../../common/security/field-cipher';
import { Clock } from '../../../common/time/clock';
import type { ProviderStatus } from '../infrastructure/providers/provider.port';
import { ProviderRegistry } from '../infrastructure/providers/provider.registry';
import { PaymentsService } from './payments.service';

export const WEBHOOK_MAX_BYTES = 64 * 1024;
/** Only these headers are kept as evidence; credentials and cookies never are. */
const KEPT_HEADERS =
  /^(content-type|user-agent|x-[a-z0-9-]*(signature|timestamp|event-id|request-id)[a-z0-9-]*)$/;

export const webhookAad = (providerCode: string) => `payment-webhook:${providerCode}`;

export type WebhookReceipt = { status: 'ACCEPTED' | 'DUPLICATE' | 'IGNORED'; webhookId: string };

/**
 * Webhook pipeline (docs/09 §4): durable insert before trusting anything, quick 200, then an
 * asynchronous job that confirms with the provider's status API. Replays and duplicates are
 * harmless by construction (unique event id and payload hash).
 */
@Injectable()
export class WebhooksService {
  private readonly logger = new Logger('PaymentWebhooks');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly cipher: FieldCipher,
    private readonly registry: ProviderRegistry,
    private readonly payments: PaymentsService,
    @InjectQueue(Queues.PAYMENTS) private readonly queue: Queue,
  ) {}

  async receive(
    providerCode: string,
    body: Buffer | undefined,
    headers: Record<string, string | string[] | undefined>,
    sourceIp: string | null,
  ): Promise<WebhookReceipt> {
    if (!body || body.length === 0) throw new AppError('VALIDATION_FAILED', 'Empty webhook body');
    if (body.length > WEBHOOK_MAX_BYTES) throw new AppError('WEBHOOK_TOO_LARGE');
    const provider = await this.registry.forEvents(providerCode);
    if (!provider) throw new AppError('NOT_FOUND');

    const flat: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(headers)) flat[k.toLowerCase()] = Array.isArray(v) ? v.join(',') : v;
    const sanitised = Object.fromEntries(Object.entries(flat).filter(([k]) => KEPT_HEADERS.test(k)));
    const payloadHash = sha256Hex(body);
    const rawBodyEnc = this.cipher.encrypt(body.toString('utf8'), webhookAad(provider.row.code));
    const parsed = await provider.adapter.parseWebhook({ body, headers: flat, receivedAt: this.clock.now() });

    if (!parsed.authentic) {
      // Namespaced hash: a forged copy of a genuine body must never block the genuine delivery.
      const forgedHash = sha256Hex(`unverified:${payloadHash}`);
      await this.prisma.inTransaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO payment_webhooks (provider_id, payload_hash, raw_body_enc, headers_sanitised, source_ip,
                                        signature_valid, status, last_error)
          VALUES (${provider.row.id}::uuid, ${forgedHash}, ${Buffer.from(rawBodyEnc)}, ${JSON.stringify(sanitised)}::jsonb,
                  ${sourceIp}::inet, false, 'SIGNATURE_INVALID'::"WebhookStatus", ${parsed.reason})
          ON CONFLICT DO NOTHING`;
        await tx.riskEvent.create({
          data: {
            type: 'WEBHOOK_FORGERY',
            severity: 'HIGH',
            details: { provider: provider.row.code, reason: parsed.reason, sourceIp, payloadHash },
          },
        });
      });
      this.logger.warn({ provider: provider.row.code, reason: parsed.reason }, 'webhook rejected');
      throw new AppError('WEBHOOK_SIGNATURE_INVALID');
    }

    const payment = parsed.refs
      ? await this.prisma.paymentTransaction.findFirst({
          where: { reference: parsed.refs.reference, providerId: provider.row.id },
          select: { id: true },
        })
      : null;

    const inserted = await this.prisma.$queryRaw<Array<{ id: string }>>`
      INSERT INTO payment_webhooks (provider_id, provider_event_id, payload_hash, raw_body_enc, headers_sanitised,
                                    source_ip, signature_valid, status, payment_transaction_id, attempts)
      VALUES (${provider.row.id}::uuid, ${parsed.eventId}, ${payloadHash}, ${Buffer.from(rawBodyEnc)},
              ${JSON.stringify(sanitised)}::jsonb, ${sourceIp}::inet, true,
              ${parsed.operation === 'IGNORED' ? 'PROCESSED' : payment ? 'RECEIVED' : 'UNMATCHED'}::"WebhookStatus",
              ${payment?.id ?? null}::uuid, 1)
      ON CONFLICT DO NOTHING
      RETURNING id`;

    if (inserted.length === 0) {
      // Same event id or same payload: count the delivery, process nothing.
      const existing = await this.prisma.paymentWebhook.findFirst({
        where: {
          providerId: provider.row.id,
          OR: [{ payloadHash }, ...(parsed.eventId ? [{ providerEventId: parsed.eventId }] : [])],
        },
        select: { id: true },
      });
      if (existing) {
        await this.prisma.paymentWebhook.update({
          where: { id: existing.id },
          data: { attempts: { increment: 1 } },
        });
      }
      return { status: 'DUPLICATE', webhookId: existing?.id ?? '' };
    }
    const webhookId = inserted[0]!.id;
    if (parsed.operation === 'IGNORED') return { status: 'IGNORED', webhookId };
    if (!payment) {
      await this.prisma.riskEvent.create({
        data: {
          type: 'WEBHOOK_UNMATCHED',
          severity: 'MEDIUM',
          details: { provider: provider.row.code, webhookId, reference: parsed.refs?.reference ?? null },
        },
      });
      return { status: 'ACCEPTED', webhookId };
    }
    await this.queue.add(
      'process-webhook',
      { webhookId, claimed: parsed.claimedStatus },
      {
        jobId: `wh-${webhookId}`,
        attempts: 8,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: true,
      },
    );
    return { status: 'ACCEPTED', webhookId };
  }

  /** payments.process-webhook: authoritative status query, then the state machine. */
  async process(webhookId: string, claimed?: string): Promise<void> {
    const webhook = await this.prisma.paymentWebhook.findUniqueOrThrow({ where: { id: webhookId } });
    if (webhook.status !== 'RECEIVED' || !webhook.paymentTransactionId) return;
    try {
      await this.payments.verify(webhook.paymentTransactionId, 'WEBHOOK', {
        webhookId,
        claimed: claimed as ProviderStatus | undefined,
      });
      await this.prisma.paymentWebhook.update({
        where: { id: webhookId },
        data: { status: 'PROCESSED', processedAt: this.clock.now() },
      });
    } catch (err) {
      await this.prisma.paymentWebhook.update({
        where: { id: webhookId },
        data: { lastError: String((err as Error).message).slice(0, 1000) },
      });
      throw err;
    }
  }

  /** Evidence view for staff; the raw body is decrypted only with transactions:read_raw. */
  async rawBody(webhookId: string): Promise<{ id: string; body: string; headers: Prisma.JsonValue }> {
    const w = await this.prisma.paymentWebhook.findUnique({
      where: { id: webhookId },
      include: { provider: true },
    });
    if (!w) throw new AppError('NOT_FOUND');
    return {
      id: w.id,
      body: this.cipher.decrypt(w.rawBodyEnc, webhookAad(w.provider.code)),
      headers: w.headersSanitised,
    };
  }
}
