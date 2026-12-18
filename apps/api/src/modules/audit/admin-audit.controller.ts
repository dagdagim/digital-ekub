import { Controller, Get, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { clientInfo } from '../../common/http/client-info';
import { AdminApi, CurrentPrincipal, RequirePermission } from '../auth/api/decorators';
import type { Principal } from '../auth/domain/principal';
import { AuditService } from './audit.service';

class ChainStatusResponse {
  @ApiProperty() valid!: boolean;
  @ApiProperty({ type: String, nullable: true, description: 'First audit record whose hash does not verify' })
  brokenAtId!: string | null;
}

@ApiTags('admin-audit')
@AdminApi()
@Controller('admin/audit')
export class AdminAuditController {
  constructor(private readonly audit: AuditService) {}

  @Get('chain-status')
  @RequirePermission('audit:read')
  @ApiBearerAuth()
  @ApiOkResponse({ type: ChainStatusResponse })
  async chainStatus(
    @CurrentPrincipal() principal: Principal,
    @Req() req: Request,
  ): Promise<ChainStatusResponse> {
    const broken = await this.audit.verifyChain();
    const c = clientInfo(req);
    await this.audit.recordStandalone({
      actorType: 'STAFF',
      actorId: principal.userId,
      action: 'admin.audit.verify_chain',
      resourceType: 'audit_log',
      outcome: 'SUCCESS',
      changes: { valid: broken === null },
      requestId: c.requestId,
      ipAddress: c.ip,
      userAgent: c.userAgent,
    });
    return { valid: broken === null, brokenAtId: broken === null ? null : broken.toString() };
  }
}
