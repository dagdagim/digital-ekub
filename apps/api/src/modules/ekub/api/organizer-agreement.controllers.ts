import { Body, Controller, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { PageInfo, PageQuery, pageLimit } from '../../../common/http/pagination';
import { AdminApi, Authenticated, CurrentPrincipal, RequirePermission } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { OrganizerAgreementService } from '../application/organizer-agreement.service';
import { AGREEMENT_LOCALES, type AgreementLocale } from '../domain/organizer-agreement';

export class OrganizerAgreementText {
  @ApiProperty() title!: string;
  @ApiProperty({ type: [String] }) clauses!: string[];
}

export class OrganizerAgreementTexts {
  @ApiProperty({ type: OrganizerAgreementText }) en!: OrganizerAgreementText;
  @ApiProperty({ type: OrganizerAgreementText }) am!: OrganizerAgreementText;
  @ApiProperty({ type: OrganizerAgreementText }) om!: OrganizerAgreementText;
}

export class OrganizerAgreementResponse {
  @ApiProperty({ example: '2026-12-31' }) version!: string;
  @ApiProperty({ description: 'Send it back when accepting: it pins the exact terms shown' })
  textHash!: string;
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'The PAYOUT_SERVICE_FEE schedule; null when none is set',
  })
  feeScheduleId!: string | null;
  @ApiProperty({ description: 'The commission on each pot: 100 = 1%' }) basisPoints!: number;
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'A fixed part of the commission, in birr',
    example: '10.00',
  })
  fixedAmount!: string | null;
  @ApiProperty({ type: OrganizerAgreementTexts }) text!: OrganizerAgreementTexts;
  @ApiProperty() accepted!: boolean;
  @ApiProperty({ nullable: true, type: String, format: 'date-time' }) acceptedAt!: string | null;
  @ApiProperty({ description: 'They accepted earlier terms; the rate or the text has changed since' })
  changedSinceLastAcceptance!: boolean;
}

export class AcceptOrganizerAgreementDto {
  @ApiProperty({ description: 'textHash from GET /users/me/organizer-agreement' })
  @Matches(/^[0-9a-f]{64}$/)
  textHash!: string;
  @ApiProperty({ enum: AGREEMENT_LOCALES, description: 'The language the terms were read in' })
  @IsIn(AGREEMENT_LOCALES as unknown as string[])
  locale!: AgreementLocale;
}

export class OrganizerAgreementAccepted {
  @ApiProperty({ format: 'date-time' }) acceptedAt!: string;
  @ApiProperty() textHash!: string;
}

/** Ekub organizers: the terms for Ekubs run through the Digital Ekub account. */
@ApiTags('ekubs')
@ApiBearerAuth()
@Controller('users/me/organizer-agreement')
export class OrganizerAgreementController {
  constructor(private readonly agreement: OrganizerAgreementService) {}

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: OrganizerAgreementResponse })
  current(@CurrentPrincipal() p: Principal): Promise<OrganizerAgreementResponse> {
    return this.agreement.current(p.userId);
  }

  @Post('accept')
  @Authenticated()
  @HttpCode(200)
  @ApiOkResponse({ type: OrganizerAgreementAccepted })
  accept(
    @CurrentPrincipal() p: Principal,
    @Body() dto: AcceptOrganizerAgreementDto,
    @Req() req: Request,
  ): Promise<OrganizerAgreementAccepted> {
    return this.agreement.accept(p, dto, clientInfo(req));
  }
}

export class OrganizerAgreementQuery extends PageQuery {
  @ApiPropertyOptional({ description: 'Only this organizer' })
  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class StaffOrganizerAgreement {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiProperty({ nullable: true, type: String }) organizerName!: string | null;
  @ApiProperty() version!: string;
  @ApiProperty({ description: '100 = 1%' }) basisPoints!: number;
  @ApiProperty({ nullable: true, type: String }) feeScheduleId!: string | null;
  @ApiProperty() locale!: string;
  @ApiProperty({ format: 'date-time' }) acceptedAt!: string;
}

export class StaffOrganizerAgreementPage {
  @ApiProperty({ type: [StaffOrganizerAgreement] }) data!: StaffOrganizerAgreement[];
  @ApiProperty({ type: PageInfo }) page!: PageInfo;
}

/** Staff: which organizers accepted which terms (and so which commission). */
@ApiTags('admin-fees')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/organizer-agreements')
export class AdminOrganizerAgreementsController {
  constructor(private readonly agreement: OrganizerAgreementService) {}

  @Get()
  @RequirePermission('fees:manage')
  @ApiOkResponse({ type: StaffOrganizerAgreementPage })
  list(@Query() q: OrganizerAgreementQuery): Promise<StaffOrganizerAgreementPage> {
    return this.agreement.adminList({ limit: pageLimit(q), cursor: q.cursor, userId: q.userId });
  }
}
