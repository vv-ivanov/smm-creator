import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { createLogger, getEnv } from "@ai-office/config";
import { createPgBoss } from "@ai-office/jobs";
import { createDatabase } from "@ai-office/db";
import { createPostPublisher } from "./post-publisher";

const env = getEnv();
const logger = createLogger({ name: "worker" });
const jobs = createPgBoss({
  connectionString: env.DATABASE_URL,
  migrate: false,
  createSchema: false,
  supervise: true,
});
const database = createDatabase(env.DATABASE_URL);
const workerId = randomUUID();
const publisher = createPostPublisher({
  db: database.db,
  jobs,
  logger,
  env,
  workerId,
});

let shuttingDown = false;
let heartbeat: NodeJS.Timeout | undefined;

async function touchHeartbeat(): Promise<void> {
  await writeFile(env.WORKER_HEARTBEAT_FILE, new Date().toISOString(), {
    mode: 0o600,
  });
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Stopping worker");
  if (heartbeat) clearInterval(heartbeat);
  if (dispatchTimer) clearInterval(dispatchTimer);
  try {
    await jobs.stop({ graceful: true, timeout: 30_000 });
  } finally {
    await database.pool.end();
  }
  process.exitCode = 0;
}

let dispatchTimer: NodeJS.Timeout | undefined;
try {
  await jobs.start();
  await publisher.register();
  await touchHeartbeat();
  heartbeat = setInterval(() => {
    touchHeartbeat().catch((error: unknown) =>
      logger.error({ error }, "Worker heartbeat failed"),
    );
  }, 5_000);
  heartbeat.unref();
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
  dispatchTimer = setInterval(() => {
    publisher
      .dispatchDuePosts()
      .catch(() => logger.error("Scheduled post dispatch failed"));
  }, 1_000);
  dispatchTimer.unref();
  void publisher
    .dispatchDuePosts()
    .catch(() => logger.error("Initial scheduled post dispatch failed"));
  logger.info({ workerId }, "Worker started");
} catch {
  logger.error("Worker failed to start");
  await database.pool.end().catch(() => undefined);
  process.exitCode = 1;
}
