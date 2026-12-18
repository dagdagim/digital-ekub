import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import type { Request } from 'express';
import { AppError } from '../../../common/errors/app-error';
import { clientAudit, clientInfo } from '../../../common/http/client-info';
import { decodeCursor, PageInfo, pageLimit, PageQuery, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { RateLimit, SkipDefaultRateLimit } from '../../../common/rate-limit/rate-limit';
import { AuditService } from '../../audit/audit.service';
import {
  AdminApi,
  Authenticated,
  CurrentPrincipal,
  Public,
  RequirePermission,
} from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { MoneyResponse } from '../../ekub/api/dto';
import { PaymentsService, PaymentView } from '../application/payments.service';
import { WebhooksService } from '../application/webhooks.service';

export class PaymentFailureResponse {
  @ApiProperty() code!: string;
  @ApiProperty({ nullable: true, type: String }) message!: string | null;
}

export class PaymentResponse {
  @ApiProperty() id!: string;
  @ApiProperty() reference!: string;
  @ApiProperty({ enum: ['CONTRIBUTION', 'LATE_FEE', 'SUBSCRIPTION', 'PAYOUT', 'REFUND'] }) purpose!: string;
  @ApiProperty({
    enum: [
      'CREATED',
      'PENDING_PROVIDER',
      'SUCCEEDED',
      'FAILED',
      'EXPIRED',
      'CANCELLED',
      'REVERSED',
      'NEEDS_REVIEW',
    ],
  })
  status!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) customerFee!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) total!: MoneyResponse;
  @ApiProperty() provider!: string;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) verifiedAt!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) expiresAt!: Date | null;
  @ApiProperty({ nullable: true, type: PaymentFailureResponse }) failure!: PaymentFailureResponse | null;
}

const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get(':id')
  @Authenticated()
  @ApiOkResponse({ type: PaymentResponse })
  get(@CurrentPrincipal() p: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<PaymentResponse> {
    return as(this.payments.get(p, id));
  }

  /** Asks the provider (never the client) what happened. */
  @Post(':id/refresh-status')
  @Authenticated()
  @HttpCode(200)
  @RateLimit({ name: 'payment-refresh', limit: 6, windowSeconds: 60, by: 'user' })
  @ApiOkResponse({ type: PaymentResponse })
  refresh(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentResponse> {
    return as(this.payments.refreshStatus(p, id));
  }
}

export class WebhookAckResponse {
  @ApiProperty() received!: boolean;
}

/** Provider callbacks: authenticated by signature, not by bearer token (docs/09 §4). */
@ApiTags('payments')
@Controller('payments/webhooks')
export class PaymentWebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post(':provider')
  @Public()
  @HttpCode(200)
  @SkipDefaultRateLimit()
  @RateLimit({
    name: 'payment-webhook',
    limit: 600,
    windowSeconds: 60,
    by: 'ip',
    limitSetting: 'WEBHOOK_RATE_LIMIT_PER_MINUTE',
  })
  @ApiOkResponse({ type: WebhookAckResponse })
  async receive(
    @Param('provider') provider: string,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<WebhookAckResponse> {
    if (!/^[A-Z0-9_]{2,50}$/.test(provider)) throw new AppError('NOT_FOUND');
    await this.webhooks.receive(provider, req.rawBody, req.headers, clientInfo(req).ip);
    return { received: true };
  }
}

// ---------------------------------------------------------------- staff views

export class AdminTransactionsQuery extends PageQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn([
    'CREATED',
    'PENDING_PROVIDER',
    'SUCCEEDED',
    'FAILED',
    'EXPIRED',
    'CANCELLED',
    'REVERSED',
    'NEEDS_REVIEW',
  ])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['CONTRIBUTION', 'LATE_FEE', 'SUBSCRIPTION', 'PAYOUT', 'REFUND'])
  purpose?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^(DEP|PAY|RFD)-[0-9A-F]{20}$/)
  reference?: string;
}

export class AdminTransactionResponse extends PaymentResponse {
  @ApiProperty() direction!: string;
  @ApiProperty({ nullable: true, type: String }) providerReferenceMasked!: string | null;
  @ApiProperty({ nullable: true, type: String }) payerUserId!: string | null;
  @ApiProperty({ nullable: true, type: String }) obligationId!: string | null;
}

export class AdminTransactionPage {
  @ApiProperty({ type: [AdminTransactionResponse] }) data!: AdminTransactionResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class PaymentEventResponse {
  @ApiProperty({ nullable: true, type: String }) fromStatus!: string | null;
  @ApiProperty() toStatus!: string;
  @ApiProperty() source!: string;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ nullable: true, type: Object }) detail!: unknown;
}

export class WebhookMetaResponse {
  @ApiProperty() id!: string;
  @ApiProperty() status!: string;
  @ApiProperty() signatureValid!: boolean;
  @ApiProperty() attempts!: number;
  @ApiProperty() receivedAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) processedAt!: Date | null;
}

export class AdminTransactionDetail extends AdminTransactionResponse {
  @ApiProperty({ type: [PaymentEventResponse] }) events!: PaymentEventResponse[];
  @ApiProperty({ type: [WebhookMetaResponse] }) webhooks!: WebhookMetaResponse[];
}

export class WebhookRawResponse {
  @ApiProperty() id!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ type: Object }) headers!: unknown;
}

const mask = (v: string | null) => (v ? `${v.slice(0, 4)}…${v.slice(-4)}` : null);

@ApiTags('admin-payments')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/transactions')
export class AdminTransactionsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly webhooks: WebhooksService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: AdminTransactionPage })
  async list(@Query() q: AdminTransactionsQuery): Promise<AdminTransactionPage> {
    const limit = pageLimit(q);
    const cursor = decodeCursor(q.cursor);
    const where: Prisma.PaymentTransactionWhereInput = {
      ...(q.status ? { status: q.status as Prisma.EnumPaymentStatusFilter['equals'] } : {}),
      ...(q.purpose ? { purpose: q.purpose as Prisma.EnumPaymentPurposeFilter['equals'] } : {}),
      ...(q.reference ? { reference: q.reference } : {}),
      ...(cursor ? { id: { lt: cursor.id } } : {}),
    };
    const rows = await this.prisma.paymentTransaction.findMany({
      where,
      include: { provider: true },
      orderBy: { id: 'desc' },
      take: limit + 1,
    });
    return toPage(
      rows,
      limit,
      (r) => this.adminView(r),
      (r) => ({ id: r.id }),
    );
  }

  @Get(':id')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: AdminTransactionDetail })
  async detail(@Param('id', ParseUUIDPipe) id: string): Promise<AdminTransactionDetail> {
    const p = await this.prisma.paymentTransaction.findUnique({
      where: { id },
      include: {
        provider: true,
        events: { orderBy: { createdAt: 'asc' } },
        webhooks: { orderBy: { receivedAt: 'asc' } },
      },
    });
    if (!p) throw new AppError('NOT_FOUND');
    return {
      ...this.adminView(p),
      events: p.events.map((e) => ({
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        source: e.source,
        createdAt: e.createdAt,
        detail: e.detail,
      })),
      webhooks: p.webhooks.map((w) => ({
        id: w.id,
        status: w.status,
        signatureValid: w.signatureValid,
        attempts: w.attempts,
        receivedAt: w.receivedAt,
        processedAt: w.processedAt,
      })),
    };
  }

  /** Raw provider body: evidence for investigations, decrypted only here and audited. */
  @Get(':id/webhooks/:webhookId/raw')
  @RequirePermission('transactions:read_raw')
  @ApiOkResponse({ type: WebhookRawResponse })
  async raw(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('webhookId', ParseUUIDPipe) webhookId: string,
    @Req() req: Request,
  ): Promise<WebhookRawResponse> {
    const w = await this.prisma.paymentWebhook.findFirst({
      where: { id: webhookId, paymentTransactionId: id },
    });
    if (!w) throw new AppError('NOT_FOUND');
    const raw = await this.webhooks.rawBody(webhookId);
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: p.userId,
      action: 'payment.webhook_raw_viewed',
      resourceType: 'payment_webhook',
      resourceId: webhookId,
      outcome: 'SUCCESS',
      ...clientAudit(clientInfo(req)),
    });
    return raw;
  }

  private adminView(p: Parameters<PaymentsService['view']>[0]): AdminTransactionResponse {
    const v: PaymentView = this.payments.view(p);
    return {
      ...(v as unknown as PaymentResponse),
      direction: p.direction,
      providerReferenceMasked: mask(p.providerReference),
      payerUserId: p.payerUserId,
      obligationId: p.obligationId,
      amount: Money.ofSantim(p.amount).toJSON(),
    };
  }
}
