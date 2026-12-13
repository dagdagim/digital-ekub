import { DynamicModule, Global, Module } from '@nestjs/common';
import { AppConfig } from './config.schema';
import { AppConfigService, loadConfig } from './config.service';

@Global()
@Module({})
export class AppConfigModule {
  static forRoot(values?: AppConfig): DynamicModule {
    const config = new AppConfigService(values ?? loadConfig());
    return {
      module: AppConfigModule,
      providers: [{ provide: AppConfigService, useValue: config }],
      exports: [AppConfigService],
    };
  }
}
