import { desc, eq } from "drizzle-orm";
import { createDatabase, posts } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { loadPostWithDeliveries } from "../../../../utils/post-queue";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  await requireTenant(event, organizationId);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const rows = await db.select().from(posts).where(eq(posts.organizationId, organizationId)).orderBy(desc(posts.createdAt)).limit(200);
  return await Promise.all(rows.map((post) => loadPostWithDeliveries(db, organizationId, post)));
});
