import { and, eq, sql } from "drizzle-orm";
import { readValidatedBody } from "h3";
import { resolveUnknownPostInputSchema } from "@ai-office/contracts";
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
    const input = await readValidatedBody(event, (body) =>
      resolveUnknownPostInputSchema.parse(body),
    );
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const updatedAt = new Date();
    const [updated] =
      input.resolution === "published"
        ? await db
            .update(posts)
            .set({
              status: "published",
              externalMessageId: input.externalMessageId,
              publishedAt: updatedAt,
              leaseOwner: null,
              leaseUntil: null,
              lastError: null,
              version: sql`${posts.version} + 1`,
              updatedAt,
            })
            .where(
              and(
                eq(posts.id, postId),
                eq(posts.organizationId, organizationId),
                eq(posts.status, "unknown"),
                eq(posts.version, input.version),
              ),
            )
            .returning()
        : await db
            .update(posts)
            .set({
              status: "scheduled",
              scheduledAt: updatedAt,
              attempts: 0,
              leaseOwner: null,
              leaseUntil: null,
              lastError: null,
              version: sql`${posts.version} + 1`,
              updatedAt,
            })
            .where(
              and(
                eq(posts.id, postId),
                eq(posts.organizationId, organizationId),
                eq(posts.status, "unknown"),
                eq(posts.version, input.version),
              ),
            )
            .returning();

    if (!updated)
      throw conflict("Материал уже обработан или изменён в другом окне");
    await audit(tenant, {
      action:
        input.resolution === "published"
          ? "post.unknown_resolved_published"
          : "post.unknown_retry_confirmed",
      entityType: "post",
      entityId: postId,
      status: input.resolution === "published" ? "success" : "warning",
      description:
        input.resolution === "published"
          ? `Владелец подтвердил публикацию в Telegram (message_id ${input.externalMessageId})`
          : "Владелец подтвердил отсутствие публикации и поставил её на повторную отправку",
      requestId: requestId(event),
    });
    return updated;
  } catch (error) {
    unwrapError(error);
  }
});
