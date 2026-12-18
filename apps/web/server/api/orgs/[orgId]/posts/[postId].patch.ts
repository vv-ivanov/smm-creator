import { and, eq } from "drizzle-orm";
import { readValidatedBody } from "h3";
import { assertPostEditable } from "@ai-office/core";
import { postInputSchema, resolveMediaKinds, resolveMediaPrompt } from "@ai-office/contracts";
import { createDatabase, posts } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { conflict, requestId, unwrapError } from "../../../../utils/http";
import {
  loadPostWithDeliveries,
  loadSelectedChannels,
  resolveChannelIds,
  syncDeliveries,
} from "../../../../utils/post-queue";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const postId = getRouterParam(event, "postId")!;
  const tenant = await requireTenant(event, organizationId);
  try {
    const input = await readValidatedBody(event, (body) => postInputSchema.parse(body));
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const current = await db.query.posts.findFirst({ where: and(eq(posts.id, postId), eq(posts.organizationId, organizationId)) });
    if (!current) throw createError({ statusCode: 404, statusMessage: "Resource not found" });
    assertPostEditable(current.status);
    if (input.version !== current.version) throw conflict();
    const channelIds = resolveChannelIds(input);
    const mediaKinds = resolveMediaKinds(input);
    const mediaPrompt = resolveMediaPrompt({ mediaPrompt: input.mediaPrompt, mediaKinds });
    await loadSelectedChannels(db, organizationId, channelIds, mediaKinds);
    const [updated] = await db.update(posts).set({
      body: input.body,
      channelId: channelIds[0] ?? null,
      mediaKinds,
      mediaPrompt,
      mediaKind: mediaKinds.includes("video")
        ? "video"
        : mediaKinds.includes("image")
          ? "image"
          : null,
      version: current.version + 1,
      updatedAt: new Date(),
    })
      .where(and(eq(posts.id, postId), eq(posts.organizationId, organizationId), eq(posts.version, current.version))).returning();
    if (!updated) throw conflict();
    await syncDeliveries(db, organizationId, postId, channelIds, null);
    await audit(tenant, { action: "post.updated", entityType: "post", entityId: postId, description: "Черновик обновлён", requestId: requestId(event) });
    return await loadPostWithDeliveries(db, organizationId, updated);
  } catch (error) { unwrapError(error); }
});
