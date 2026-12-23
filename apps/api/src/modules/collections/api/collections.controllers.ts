import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { PageInfo, pageLimit, PageQuery } from '../../../common/http/pagination';
import { AdminApi, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { FileUrlResponse } from '../../contributions/api/contributions.controllers';
import { MoneyResponse } from '../../ekub/api/dto';
import { TrustResponse } from '../../users/api/dto';
import { CompanyAccountsService } from '../application/company-accounts.service';
import { DepositsService } from '../application/deposits.service';

const as = <T>(p: Promise<unknown>): Promise<T> => p as Promise<T>;
const PROVIDER = /^(TELEBIRR|MPESA_ET|CBE_BIRR|BANK:[A-Z0-9_]{2,20})$/;

// ---------------------------------------------------------------- company accounts

export class CreateCompanyAccountDto {
  @ApiProperty({ example: 'TELEBIRR', description: 'TELEBIRR | CBE_BIRR | MPESA_ET | BANK:<code>' })
  @Matches(PROVIDER)
  providerCode!: string;

  @ApiProperty({ example: '0911234567', description: 'Wallet phone number, or bank account number' })
  @IsString()
  @MinLength(6)
  @MaxLength(30)
  accountNumber!: string;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  accountHolderName!: string;

  @ApiProperty({
    minLength: 5,
    maxLength: 1000,
    description: 'Why this account; the second approver reads it',
  })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export class DisableCompanyAccountDto {
  @ApiProperty({ minLength: 5, maxLength: 1000 })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export class CompanyAccountResponse {
  @ApiProperty() id!: string;
  @ApiProperty() providerCode!: string;
  @ApiProperty({ example: '+2519****4567' }) accountMasked!: string;
  @ApiProperty() accountHolderName!: string;
  @ApiProperty({ enum: ['PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'DISABLED'] }) status!: string;
  @ApiProperty({ nullable: true, type: String }) approvalRequestId!: string | null;
  @ApiProperty() createdById!: string;
  @ApiProperty({ nullable: true, type: Date }) activatedAt!: Date | null;
  @ApiProperty({ nullable: true, type: Date }) disabledAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

// ---------------------------------------------------------------- deposits

export class DepositsQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' })
  @IsOptional()
  @IsIn(['PENDING', 'APPROVED', 'REJECTED'])
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export class DepositDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional({ minLength: 3, maxLength: 500, description: 'Required to reject; the payer sees it' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;
}

export class DepositPayer {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) phoneMasked!: string | null;
  @ApiProperty() kycLevel!: string;
  @ApiProperty({ type: TrustResponse }) trust!: TrustResponse;
}

export class DepositGroup {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class DepositItem {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['PENDING_ATTESTATION', 'CONFIRMED', 'REJECTED', 'REVERSED'] }) status!: string;
  @ApiProperty({ type: DepositGroup }) group!: DepositGroup;
  @ApiProperty() roundNumber!: number;
  @ApiProperty({ type: DepositPayer }) payer!: DepositPayer;
  @ApiProperty({ type: MoneyResponse }) amount!: MoneyResponse;
  @ApiProperty({ type: MoneyResponse, description: 'What was due' }) expected!: MoneyResponse;
  @ApiProperty({ nullable: true, type: String }) providerCode!: string | null;
  @ApiProperty({ nullable: true, type: String }) externalReference!: string | null;
  @ApiProperty() hasEvidence!: boolean;
  @ApiProperty({ type: [String] }) riskFlags!: string[];
  @ApiProperty({ nullable: true, type: String }) rejectionReason!: string | null;
  @ApiProperty() paidAt!: Date;
  @ApiProperty() recordedAt!: Date;
  @ApiProperty({ nullable: true, type: Date }) decidedAt!: Date | null;
}

export class DepositPage {
  @ApiProperty({ type: [DepositItem] }) data!: DepositItem[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

@ApiTags('admin-collections')
@ApiBearerAuth()
@AdminApi()
@Controller('admin')
export class AdminCollectionsController {
  constructor(
    private readonly accounts: CompanyAccountsService,
    private readonly deposits: DepositsService,
  ) {}

  @Get('company-accounts')
  @RequirePermission('config:read')
  @ApiOkResponse({ type: [CompanyAccountResponse] })
  listAccounts(): Promise<CompanyAccountResponse[]> {
    return as(this.accounts.list());
  }

  /** Enters an account; it is used only after a second admin approves it. */
  @Post('company-accounts')
  @Idempotent()
  @RequirePermission('config:request_change')
  @ApiCreatedResponse({ type: CompanyAccountResponse })
  createAccount(
    @CurrentPrincipal() p: Principal,
    @Body() dto: CreateCompanyAccountDto,
    @Req() req: Request,
  ): Promise<CompanyAccountResponse> {
    return as(this.accounts.create(p, dto, clientInfo(req)));
  }

  /** Takes an account out of use at once. */
  @Post('company-accounts/:id/disable')
  @Idempotent()
  @RequirePermission('config:request_change')
  @HttpCode(200)
  @ApiOkResponse({ type: CompanyAccountResponse })
  disableAccount(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DisableCompanyAccountDto,
    @Req() req: Request,
  ): Promise<CompanyAccountResponse> {
    return as(this.accounts.disable(p, id, dto.reason, clientInfo(req)));
  }

  @Get('deposits')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: DepositPage })
  listDeposits(@Query() q: DepositsQuery): Promise<DepositPage> {
    return as(this.deposits.list({ status: q.status ?? 'PENDING', limit: pageLimit(q), cursor: q.cursor }));
  }

  /** 60-second link to the payment screenshot; every view is written to the audit log. */
  @Get('deposits/:id/evidence-url')
  @RequirePermission('transactions:read')
  @ApiOkResponse({ type: FileUrlResponse })
  depositEvidence(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<FileUrlResponse> {
    return as(this.deposits.evidenceUrl(p, id, clientInfo(req)));
  }

  /** `payments:resolve` needs a fresh two-step code. */
  @Post('deposits/:id/decision')
  @Idempotent()
  @RequirePermission('payments:resolve')
  @HttpCode(200)
  @ApiOkResponse({ description: 'The payment record after the decision' })
  decideDeposit(
    @CurrentPrincipal() p: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DepositDecisionDto,
    @Req() req: Request,
  ): Promise<unknown> {
    return this.deposits.decide(p, id, dto, clientInfo(req));
  }
}
