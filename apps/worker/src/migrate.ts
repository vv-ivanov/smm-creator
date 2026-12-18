import { createLogger, getEnv } from "@ai-office/config";
import { grantRuntimePrivileges, runDrizzleMigrations } from "@ai-office/db";
import { PgBoss } from "@ai-office/jobs";

const logger = createLogger({ name: "migrate" });
const env = getEnv();
const databaseUrl = env.MIGRATION_DATABASE_URL ?? env.DATABASE_URL;
const boss = new PgBoss({
  connectionString: databaseUrl,
  schema: "pgboss",
  migrate: true,
  supervise: false,
  createSchema: true,
});

try {
  await runDrizzleMigrations(databaseUrl);
  await boss.start();
  await boss.stop({ graceful: false, close: true });
  await grantRuntimePrivileges(databaseUrl, env.APP_DB_USER);
  logger.info("Database and pg-boss migrations completed");
} catch (error) {
  await boss.stop({ graceful: false, close: true }).catch(() => undefined);
  logger.error({ error }, "Database migration failed");
  process.exitCode = 1;
}
