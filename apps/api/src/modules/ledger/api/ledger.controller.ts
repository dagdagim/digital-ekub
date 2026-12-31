import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import { AppError } from '../../../common/errors/app-error';
import { decodeCursor, PageInfo, pageLimit, PageQuery, toPage } from '../../../common/http/pagination';
import { Money } from '../../../common/money/money';
import { PrismaService } from '../../../common/persistence/prisma.service';
import { AdminApi, RequirePermission } from '../../auth/api/decorators';
import { MoneyResponse } from '../../ekub/api/dto';
import { IntegrityReport, LedgerIntegrityService } from '../application/integrity.service';
import { journalView, LedgerService } from '../application/ledger.service';

export class LedgerAccountsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ['CUSTODY', 'TRACKING'] })
  @IsOptional()
  @IsIn(['CUSTODY', 'TRACKING'])
  book?: 'CUSTODY' | 'TRACKING';

  @ApiPropertyOptional({ description: 'Account code prefix, e.g. CUSTODY:LIABILITY:GROUP_POOL' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z_:0-9a-f-]{1,150}$/)
  codePrefix?: string;
}

export class TrialBalanceQuery {
  @ApiPropertyOptional({ enum: ['CUSTODY', 'TRACKING'], description: 'Empty: CUSTODY, the money held.' })
  @IsOptional()
  @IsIn(['CUSTODY', 'TRACKING'])
  book?: 'CUSTODY' | 'TRACKING';
}

export class LedgerAccountResponse {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty({ enum: ['CUSTODY', 'TRACKING'] }) book!: string;
  @ApiProperty() type!: string;
  @ApiProperty() normalBalance!: string;
  @ApiProperty() name!: string;
  @ApiProperty() allowNegative!: boolean;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: MoneyResponse }) balance!: MoneyResponse;
  @ApiProperty() entryCount!: string;
}

export class LedgerAccountPage {
  @ApiProperty({ type: [LedgerAccountResponse] }) data!: LedgerAccountResponse[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

export class TrialBalanceRowResponse {
  @ApiProperty() code!: string;
  @ApiProperty() type!: string;
  @ApiProperty({ type: MoneyResponse }) debitTotal!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) creditTotal!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) balance!: MoneyResponse;
}

export class TrialBalanceResponse {
  @ApiProperty() book!: string;
  @ApiProperty({ type: MoneyResponse }) totalDebits!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse }) totalCredits!: MoneyResponse;
  @ApiProperty() balanced!: boolean;
  @ApiProperty({ type: [TrialBalanceRowResponse] }) accounts!: TrialBalanceRowResponse[];
}

export class JournalEntryResponse {
  @ApiProperty() line!: number;
  @ApiProperty() account!: string;
  @ApiProperty({ enum: ['DEBIT', 'CREDIT'] }) direction!: string;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
}

export class JournalResponse {
  @ApiProperty() id!: string;
  @ApiProperty() book!: string;
  @ApiProperty() type!: string;
  @ApiProperty() idempotencyKey!: string;
  @ApiProperty() description!: string;
  @ApiProperty() effectiveDate!: string;
  @ApiProperty() postedAt!: string;
  @ApiProperty() postedByType!: string;
  @ApiProperty() sourceType!: string;
  @ApiProperty() sourceId!: string;
  @ApiProperty({ nullable: true, type: String }) groupId!: string | null;
  @ApiProperty({ nullable: true, type: String }) reversesTransactionId!: string | null;
  @ApiProperty({ type: [JournalEntryResponse] }) entries!: JournalEntryResponse[];
}

export class IntegrityFindingResponse {
  @ApiProperty() check!: string;
  @ApiProperty() subject!: string;
  @ApiProperty({ type: Object }) detail!: Record<string, unknown>;
}

export class IntegrityReportResponse {
  @ApiProperty() checkedAt!: string;
  @ApiProperty() ok!: boolean;
  @ApiProperty() accountsChecked!: number;
  @ApiProperty({ type: [IntegrityFindingResponse] }) findings!: IntegrityFindingResponse[];
}

/** Read-only ledger views for finance and audit staff (docs/05 §15). */
@ApiTags('admin-ledger')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/ledger')
export class AdminLedgerController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly integrity: LedgerIntegrityService,
  ) {}

  @Get('accounts')
  @RequirePermission('ledger:read')
  @ApiOkResponse({ type: LedgerAccountPage })
  async accounts(@Query() q: LedgerAccountsQuery): Promise<LedgerAccountPage> {
    const limit = pageLimit(q);
    const cursor = decodeCursor(q.cursor);
    const rows = await this.prisma.ledgerAccount.findMany({
      where: {
        ...(q.book ? { book: q.book } : {}),
        ...(q.codePrefix ? { code: { startsWith: q.codePrefix } } : {}),
        ...(cursor ? { code: { gt: cursor.k ?? '' } } : {}),
      },
      include: { balance: true },
      orderBy: { code: 'asc' },
      take: limit + 1,
    });
    return toPage(
      rows,
      limit,
      (a) => ({
        id: a.id,
        code: a.code,
        book: a.book,
        type: a.type,
        normalBalance: a.normalBalance,
        name: a.name,
        allowNegative: a.allowNegative,
        isActive: a.isActive,
        balance: Money.ofSantim(a.balance?.balance ?? 0n).toJSON(),
        entryCount: String(a.balance?.entryCount ?? 0n),
      }),
      (a) => ({ k: a.code, id: a.id }),
    );
  }

  @Get('trial-balance')
  @RequirePermission('ledger:read')
  @ApiOkResponse({ type: TrialBalanceResponse })
  async trialBalance(@Query() q: TrialBalanceQuery): Promise<TrialBalanceResponse> {
    const tb = await this.ledger.trialBalance(q.book ?? 'CUSTODY');
    return {
      book: tb.book,
      totalDebits: tb.totalDebits.toJSON(),
      totalCredits: tb.totalCredits.toJSON(),
      balanced: tb.balanced,
      accounts: tb.accounts.map((a) => ({
        code: a.code,
        type: a.type,
        debitTotal: a.debitTotal.toJSON(),
        creditTotal: a.creditTotal.toJSON(),
        balance: a.balance.toJSON(),
      })),
    };
  }

  @Get('transactions/:id')
  @RequirePermission('ledger:read')
  @ApiOkResponse({ type: JournalResponse })
  async transaction(@Param('id', ParseUUIDPipe) id: string): Promise<JournalResponse> {
    const txn = await this.prisma.ledgerTransaction.findUnique({
      where: { id },
      include: { entries: { include: { account: { select: { code: true } } } } },
    });
    if (!txn) throw new AppError('NOT_FOUND');
    return journalView(txn) as unknown as JournalResponse;
  }

  @Post('integrity-check')
  @RequirePermission('recon:run')
  @HttpCode(200)
  @ApiOkResponse({ type: IntegrityReportResponse })
  runIntegrity(): Promise<IntegrityReport> {
    return this.integrity.run();
  }
}
