import { readValidatedBody } from "h3";
import { postInputSchema, resolveMediaKinds, resolveMediaPrompt } from "@ai-office/contracts";
import { createDatabase, posts } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { requestId, unwrapError } from "../../../../utils/http";
import {
  loadPostWithDeliveries,
  loadSelectedChannels,
  resolveChannelIds,
  syncDeliveries,
} from "../../../../utils/post-queue";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const tenant = await requireTenant(event, organizationId);
  try {
    const input = await readValidatedBody(event, (body) => postInputSchema.parse(body));
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const channelIds = resolveChannelIds(input);
    const mediaKinds = resolveMediaKinds(input);
    const mediaPrompt = resolveMediaPrompt({ mediaPrompt: input.mediaPrompt, mediaKinds });
    await loadSelectedChannels(db, organizationId, channelIds, mediaKinds);
    const [created] = await db
      .insert(posts)
      .values({
        organizationId,
        body: input.body,
        channelId: channelIds[0] ?? null,
        mediaKinds,
        mediaPrompt,
        mediaKind: mediaKinds.includes("video")
          ? "video"
          : mediaKinds.includes("image")
            ? "image"
            : null,
      })
      .returning();
    if (!created) throw createError({ statusCode: 500, statusMessage: "Post was not created" });
    await syncDeliveries(db, organizationId, created.id, channelIds, null);
    await audit(tenant, { action: "post.created", entityType: "post", entityId: created.id, description: "Черновик создан", requestId: requestId(event) });
    setResponseStatus(event, 201);
    return await loadPostWithDeliveries(db, organizationId, created);
  } catch (error) { unwrapError(error); }
});
