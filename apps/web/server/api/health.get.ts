import { sql } from "drizzle-orm";
import { createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";

export default defineEventHandler(async (_event) => {
  try {
    const { db, pool } = createDatabase(getEnv().DATABASE_URL);
    await db.execute(sql`select 1`);
    await pool.end();
    return { status: "ok" };
  } catch {
    throw createError({
      statusCode: 503,
      statusMessage: "Database unavailable",
      data: { code: "DATABASE_UNAVAILABLE" },
    });
  }
});
