import { getEnv } from "@ai-office/config";
import { createDatabase } from "@ai-office/db";
import { requireTenant } from "../../../../utils/tenant";
export default defineEventHandler(async (event) => {
  const org = getRouterParam(event, "orgId")!;
  await requireTenant(event, org);
  const { pool } = createDatabase(getEnv().DATABASE_URL);
  try {
    const f = (
      await pool.query(
        "select mime,content from app.generated_files where organization_id=$1 and run_id=$2",
        [org, getRouterParam(event, "id")],
      )
    ).rows[0];
    if (!f) throw createError({ statusCode: 404 });
    setResponseHeaders(event, {
      "Content-Type": f.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return f.content;
  } finally {
    await pool.end();
  }
});
