import { DynamicModule, Module } from '@nestjs/common';
import { AdminProxiesController, ProxiesController } from './api/proxies.controllers';
import { ProxiesService } from './application/proxies.service';

/** Relatives who manage a member's Ekub payments (API only: consent uses the SMS code service). */
@Module({})
export class ProxiesModule {
  static register(opts: { admin: boolean }): DynamicModule {
    return {
      module: ProxiesModule,
      controllers: opts.admin ? [ProxiesController, AdminProxiesController] : [ProxiesController],
      providers: [ProxiesService],
    };
  }
}
