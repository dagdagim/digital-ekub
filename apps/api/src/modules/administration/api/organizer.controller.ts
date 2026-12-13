import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import type { Request } from 'express';
import { clientInfo } from '../../../common/http/client-info';
import { pageLimit, PageQuery } from '../../../common/http/pagination';
import { RateLimit } from '../../../common/rate-limit/rate-limit';
import { Authenticated, CurrentPrincipal } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { OrganizerService } from '../application/organizer.service';
import { ORGANIZER_REPORTS, OrganizerReport, ReportsService } from '../application/reports.service';

class OrganizerReportDto {
  @ApiProperty({ enum: ORGANIZER_REPORTS }) @IsIn([...ORGANIZER_REPORTS]) type!: OrganizerReport;
}

/** Organizer dashboard and reports; every group route checks the caller manages the group. */
@ApiTags('organizer')
@ApiBearerAuth()
@Controller('organizer')
export class OrganizerController {
  constructor(
    private readonly organizer: OrganizerService,
    private readonly reports: ReportsService,
  ) {}

  @Get('dashboard')
  @Authenticated()
  dashboard(@CurrentPrincipal() principal: Principal) {
    return this.organizer.dashboard(principal);
  }

  @Get('ekubs/:id/outstanding')
  @Authenticated()
  outstanding(@CurrentPrincipal() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.organizer.outstanding(principal, id);
  }

  @Get('ekubs/:id/activity')
  @Authenticated()
  activity(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageQuery,
  ) {
    return this.organizer.activity(principal, id, { cursor: q.cursor, limit: pageLimit(q) });
  }

  @Post('ekubs/:id/reports')
  @Authenticated()
  @RateLimit({ name: 'organizer-report', limit: 20, windowSeconds: 86400, by: 'user' })
  @HttpCode(202)
  requestReport(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OrganizerReportDto,
  ) {
    return this.reports.requestOrganizer(principal, id, dto.type);
  }

  @Get('reports/:id')
  @Authenticated()
  getReport(
    @CurrentPrincipal() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.reports.get(principal, id, 'ORGANIZER', clientInfo(req));
  }
}
