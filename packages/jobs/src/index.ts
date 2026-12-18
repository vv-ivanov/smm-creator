import { PgBoss, type Job } from "pg-boss";
import type { JobName, JobSendOptions, JobsPort } from "@ai-office/core";

export type PgBossOptions = ConstructorParameters<typeof PgBoss>[0];

export class PgBossJobs implements JobsPort {
  constructor(private readonly boss: PgBoss) {}

  async createQueue(name: JobName): Promise<void> {
    await this.boss.createQueue(name);
  }

  async start(): Promise<void> {
    await this.boss.start();
  }

  async stop(options?: { graceful?: boolean; timeout?: number }): Promise<void> {
    await this.boss.stop(options);
  }

  async send(
    name: JobName,
    payload: Record<string, unknown>,
    options: JobSendOptions = {},
  ): Promise<string | null> {
    return this.boss.send(name, payload, options);
  }

  async work(
    name: JobName,
    handler: (jobs: Job<Record<string, unknown>>[]) => Promise<void>,
  ): Promise<string> {
    return this.boss.work(name, handler);
  }
}

export function createPgBoss(options: PgBossOptions): PgBossJobs {
  return new PgBossJobs(
    new PgBoss({
      schema: "pgboss",
      ...options,
    }),
  );
}

export { PgBoss } from "pg-boss";
export type { Job } from "pg-boss";
