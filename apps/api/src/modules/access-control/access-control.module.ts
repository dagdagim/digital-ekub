import { Global, Module } from '@nestjs/common';
import { PermissionService } from './application/permission.service';

@Global()
@Module({
  providers: [PermissionService],
  exports: [PermissionService],
})
export class AccessControlModule {}
