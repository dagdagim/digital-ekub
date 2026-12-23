import { Processor } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { Job } from 'bullmq';
import { GracefulWorkerHost } from '../../common/queue/graceful-worker-host';
import { Queues } from '../../common/queue/queues';
import { AppConfigService } from '../../config/config.service';
import { FilesController } from './api/files.controller';
import { FilesService, ScanJob } from './application/files.service';
import {
  ClamdScanner,
  MALWARE_SCANNER,
  SignatureScanner,
  StrictScanner,
} from './infrastructure/malware-scanner';
import { MemoryObjectStorage, OBJECT_STORAGE, S3ObjectStorage } from './infrastructure/object-storage';

/** Producer side and the HTTP API; global so KYC and disputes can verify files. */
@Global()
@Module({
  controllers: [FilesController],
  providers: [
    FilesService,
    {
      provide: OBJECT_STORAGE,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        config.get('STORAGE_DRIVER') === 'memory' ? new MemoryObjectStorage() : new S3ObjectStorage(config),
    },
    {
      provide: MALWARE_SCANNER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        config.get('MALWARE_SCANNER') === 'clamd'
          ? new ClamdScanner(config)
          : config.get('MALWARE_SCANNER') === 'strict'
            ? new StrictScanner()
            : new SignatureScanner(),
    },
  ],
  exports: [FilesService, OBJECT_STORAGE],
})
export class FilesModule {}

@Processor(Queues.FILES, { concurrency: 5 })
export class FileScanProcessor extends GracefulWorkerHost {
  constructor(private readonly files: FilesService) {
    super();
  }

  async process(job: Job<ScanJob>): Promise<string> {
    return this.files.scan(job.data.fileId);
  }
}

/** Worker side: scanning runs in the worker process (and in-process in integration tests). */
@Module({ providers: [FileScanProcessor] })
export class FilesWorkerModule {}
