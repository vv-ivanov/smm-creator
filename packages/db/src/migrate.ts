import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { schema } from "./connection";

const migrationsFolder = fileURLToPath(new URL("../migrations/", import.meta.url));
const migrationLockKey = 1_847_263_921;

export async function runDrizzleMigrations(databaseUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  const client = await pool.connect();
  let locked = false;
  try {
    await client.query("SELECT pg_advisory_lock($1)", [migrationLockKey]);
    locked = true;
    await migrate(drizzle(client, { schema }), { migrationsFolder });
  } finally {
    if (locked) {
      await client.query("SELECT pg_advisory_unlock($1)", [migrationLockKey]);
    }
    client.release();
    await pool.end();
  }
}

export async function grantRuntimePrivileges(databaseUrl: string, role: string): Promise<void> {
  if (!/^[a-z_][a-z0-9_]*$/.test(role)) {
    throw new Error("Invalid runtime database role name");
  }
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  try {
    await pool.query(`
      GRANT USAGE ON SCHEMA auth, app, pgboss TO "${role}";
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth, app, pgboss TO "${role}";
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA auth, app, pgboss TO "${role}";
      ALTER DEFAULT PRIVILEGES IN SCHEMA auth, app, pgboss
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${role}";
      ALTER DEFAULT PRIVILEGES IN SCHEMA auth, app, pgboss
        GRANT USAGE, SELECT ON SEQUENCES TO "${role}";
      REVOKE UPDATE, DELETE ON app.audit_events FROM "${role}";
    `);
  } finally {
    await pool.end();
  }
}
