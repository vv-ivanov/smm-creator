import { and, eq } from "drizzle-orm";
import { assertPostTransition } from "@ai-office/core";
import { createDatabase, posts } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../../utils/tenant";
import { audit } from "../../../../../utils/audit";
import { conflict, requestId, unwrapError } from "../../../../../utils/http";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const postId = getRouterParam(event, "postId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  try {
    const { version } = await readBody(event);
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const current = await db.query.posts.findFirst({ where: and(eq(posts.id, postId), eq(posts.organizationId, organizationId)) });
    if (!current) throw createError({ statusCode: 404, statusMessage: "Resource not found" });
    assertPostTransition(current.status, "draft");
    if (version !== current.version) throw conflict();
    const [updated] = await db.update(posts).set({ status: "draft", scheduledAt: null, version: current.version + 1, updatedAt: new Date() })
      .where(and(eq(posts.id, postId), eq(posts.organizationId, organizationId), eq(posts.version, current.version))).returning();
    await audit(tenant, { action: "post.unscheduled", entityType: "post", entityId: postId, description: "Публикация снята с расписания", requestId: requestId(event) });
    return updated;
  } catch (error) { unwrapError(error); }
});
