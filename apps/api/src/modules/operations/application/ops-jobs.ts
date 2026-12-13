import { Injectable } from '@nestjs/common';

export interface OpsJob {
  /** Tick interval; omitted for on-demand jobs. */
  everyMs?: number;
  run(data: Record<string, unknown>): Promise<unknown>;
}

/**
 * Handlers for the `ops` queue. A queue has exactly one processor, so modules (disputes, risk)
 * register their periodic ticks here instead of declaring their own @Processor on it.
 */
@Injectable()
export class OpsJobs {
  private readonly jobs = new Map<string, OpsJob>();

  register(name: string, job: OpsJob): void {
    this.jobs.set(name, job);
  }

  get(name: string): OpsJob | undefined {
    return this.jobs.get(name);
  }

  scheduled(): Array<[string, number]> {
    return [...this.jobs.entries()].filter(([, j]) => j.everyMs).map(([n, j]) => [n, j.everyMs!]);
  }
}
