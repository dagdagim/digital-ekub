import { WorkerHost } from '@nestjs/bullmq';
import { OnModuleDestroy } from '@nestjs/common';

/**
 * Closes the BullMQ worker in onModuleDestroy, i.e. before PrismaService disconnects
 * (onApplicationShutdown). Otherwise a job picked up during shutdown would silently
 * reopen a database connection. In-flight jobs are awaited by worker.close().
 */
export abstract class GracefulWorkerHost extends WorkerHost implements OnModuleDestroy {
  async onModuleDestroy(): Promise<void> {
    let worker: { close: () => Promise<void> } | undefined;
    try {
      worker = this.worker;
    } catch {
      return; // never initialised
    }
    await worker.close();
  }
}
