import { and, aiProfiles, aiRuns, createDatabase, eq } from "@ai-office/db";
import { desc } from "drizzle-orm";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../utils/tenant";

export default defineEventHandler(async (event) => {
  const org = getRouterParam(event, "orgId")!;
  await requireTenant(event, org);
  const { db, pool } = createDatabase(getEnv().DATABASE_URL);
  try {
    const [profile] = await db
      .select({
        niche: aiProfiles.niche,
        businessName: aiProfiles.businessName,
      })
      .from(aiProfiles)
      .where(eq(aiProfiles.organizationId, org))
      .limit(1);
    const rows = await db
      .select({
        id: aiRuns.id,
        input: aiRuns.input,
        output: aiRuns.output,
        createdAt: aiRuns.createdAt,
      })
      .from(aiRuns)
      .where(
        and(
          eq(aiRuns.organizationId, org),
          eq(aiRuns.promptVersion, "trends-v1"),
          eq(aiRuns.status, "completed"),
        ),
      )
      .orderBy(desc(aiRuns.createdAt))
      .limit(10);
    return {
      defaultTopic: profile?.niche || profile?.businessName || "",
      searches: rows.map((row) => ({
        id: row.id,
        ...(row.input as object),
        ...(row.output as object),
        createdAt: row.createdAt,
      })),
    };
  } finally {
    await pool.end();
  }
});
