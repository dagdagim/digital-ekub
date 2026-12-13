import { Global, Module } from '@nestjs/common';
import { OutboxService } from './outbox/outbox.service';
import { PrismaService } from './persistence/prisma.service';
import { FieldCipher } from './security/field-cipher';
import { Clock } from './time/clock';

/** Cross-cutting infrastructure shared by every module (api and worker). */
@Global()
@Module({
  providers: [PrismaService, Clock, OutboxService, FieldCipher],
  exports: [PrismaService, Clock, OutboxService, FieldCipher],
})
export class CommonModule {}
