import { and, eq } from "drizzle-orm";
import { createDatabase, posts } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { loadPostWithDeliveries } from "../../../../utils/post-queue";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const postId = getRouterParam(event, "postId")!;
  await requireTenant(event, organizationId);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const post = await db.query.posts.findFirst({ where: and(eq(posts.id, postId), eq(posts.organizationId, organizationId)) });
  if (!post) throw createError({ statusCode: 404, statusMessage: "Resource not found" });
  return await loadPostWithDeliveries(db, organizationId, post);
});
