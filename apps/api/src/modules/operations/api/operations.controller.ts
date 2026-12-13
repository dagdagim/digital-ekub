import { getQueueToken } from '@nestjs/bullmq';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import type { AlertStatus, DeadLetterStatus, RiskSeverity } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Queue } from 'bullmq';
import { pageLimit, PageQuery } from '../../../common/http/pagination';
import { Idempotent } from '../../../common/idempotency/idempotency.interceptor';
import { ALL_QUEUES } from '../../../common/queue/queues';
import { AdminApi, CurrentPrincipal, RequirePermission, RequireStepUp } from '../../auth/api/decorators';
import type { Principal } from '../../auth/domain/principal';
import { AlertsService } from '../application/alerts.service';
import { DeadLettersService } from '../application/dead-letters.service';
import { FireDrillService } from '../application/fire-drill.service';
import { OpsMonitor, RuleState } from '../application/ops-monitor';

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

class AlertQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'] })
  @IsOptional()
  @IsIn(['OPEN', 'ACKNOWLEDGED', 'RESOLVED'])
  status?: AlertStatus;

  @ApiPropertyOptional({ enum: SEVERITIES })
  @IsOptional()
  @IsIn(SEVERITIES)
  severity?: RiskSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Z_]{2,64}$/)
  kind?: string;
}

class DeadLetterQuery extends PageQuery {
  @ApiPropertyOptional({ enum: ['OPEN', 'REPLAYED', 'DISCARDED'] })
  @IsOptional()
  @IsIn(['OPEN', 'REPLAYED', 'DISCARDED'])
  status?: DeadLetterStatus;

  @ApiPropertyOptional({ enum: ALL_QUEUES })
  @IsOptional()
  @IsIn([...ALL_QUEUES])
  queue?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  financial?: boolean;
}

class OpsNoteDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

class OpsDiagnosisDto {
  @ApiProperty({ minLength: 5, maxLength: 1000, description: 'Diagnosis: why this is safe' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  note!: string;
}

class FireDrillResponse {
  @ApiProperty() drillId!: string;
  @ApiProperty() queue!: string;
  @ApiProperty() jobId!: string;
}

class RuleStateResponse implements RuleState {
  @ApiProperty() rule!: string;
  @ApiProperty() active!: boolean;
  @ApiProperty({ enum: SEVERITIES }) severity!: RiskSeverity;
  @ApiProperty() value!: number;
  @ApiProperty() threshold!: number;
}

class QueueHealth {
  @ApiProperty() queue!: string;
  @ApiProperty() waiting!: number;
  @ApiProperty() active!: number;
  @ApiProperty() delayed!: number;
  @ApiProperty() failed!: number;
  @ApiProperty() paused!: boolean;
}

@ApiTags('admin-operations')
@ApiBearerAuth()
@AdminApi()
@Controller('admin/operations')
export class AdminOperationsController {
  constructor(
    private readonly alerts: AlertsService,
    private readonly deadLetters: DeadLettersService,
    private readonly drills: FireDrillService,
    private readonly monitor: OpsMonitor,
    private readonly moduleRef: ModuleRef,
  ) {}

  @Get('alerts')
  @RequirePermission('ops:read')
  listAlerts(@Query() q: AlertQuery) {
    return this.alerts.list({ ...q, limit: pageLimit(q) });
  }

  @Post('alerts/:id/acknowledge')
  @RequirePermission('ops:manage')
  @HttpCode(200)
  acknowledge(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OpsNoteDto,
  ) {
    return this.alerts.acknowledge(staff, id, dto.note);
  }

  @Post('alerts/:id/resolve')
  @RequirePermission('ops:manage')
  @HttpCode(200)
  resolve(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OpsNoteDto,
  ) {
    return this.alerts.resolve(staff, id, dto.note);
  }

  @Get('dead-letters')
  @RequirePermission('ops:read')
  listDeadLetters(@Query() q: DeadLetterQuery) {
    return this.deadLetters.list({ ...q, limit: pageLimit(q) });
  }

  @Get('dead-letters/:id')
  @RequirePermission('ops:read')
  getDeadLetter(@Param('id', ParseUUIDPipe) id: string) {
    return this.deadLetters.get(id);
  }

  /** Financial dead letters are only ever replayed by an operator after diagnosis (docs/12 §3). */
  @Post('dead-letters/:id/replay')
  @RequirePermission('ops:manage')
  @RequireStepUp()
  @Idempotent()
  @HttpCode(200)
  replay(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OpsDiagnosisDto,
  ) {
    return this.deadLetters.replay(staff, id, dto.note);
  }

  @Post('dead-letters/:id/discard')
  @RequirePermission('ops:manage')
  @RequireStepUp()
  @HttpCode(200)
  discard(
    @CurrentPrincipal() staff: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OpsDiagnosisDto,
  ) {
    return this.deadLetters.discard(staff, id, dto.note);
  }

  @Get('queues')
  @RequirePermission('ops:read')
  @ApiOkResponse({ type: [QueueHealth] })
  async queues(): Promise<QueueHealth[]> {
    return Promise.all(
      ALL_QUEUES.map(async (name) => {
        const q = this.moduleRef.get<Queue>(getQueueToken(name), { strict: false });
        const c = await q.getJobCounts('waiting', 'active', 'delayed', 'failed');
        return {
          queue: name,
          waiting: c.waiting ?? 0,
          active: c.active ?? 0,
          delayed: c.delayed ?? 0,
          failed: c.failed ?? 0,
          paused: await q.isPaused(),
        };
      }),
    );
  }

  @Post('monitor/run')
  @RequirePermission('ops:manage')
  @HttpCode(200)
  @ApiOkResponse({ type: [RuleStateResponse] })
  runMonitor(): Promise<RuleState[]> {
    return this.monitor.run();
  }

  @Post('fire-drill')
  @RequirePermission('ops:manage')
  @RequireStepUp()
  @HttpCode(202)
  @ApiAcceptedResponse({ type: FireDrillResponse })
  fireDrill(@CurrentPrincipal() staff: Principal, @Body() dto: OpsNoteDto): Promise<FireDrillResponse> {
    return this.drills.start(staff, dto.note);
  }
}
