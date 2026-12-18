import { and, eq } from "drizzle-orm";
import { createDatabase, postDeliveries, posts } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { badRequest, requestId, unwrapError } from "../../../../utils/http";

/**
 * Deletes a queued material together with its deliveries, straight from
 * the list — no need to open the detail page first.
 *
 * Guard rails:
 * - Only terminal-or-queued states can be removed: draft, review,
 *   scheduled and failed. A post that is actively publishing (or in the
 *   ambiguous `unknown` state) must be resolved first, otherwise the
 *   worker could publish something the user just deleted.
 * - Published/cancelled posts stay as history; deleting them would erase
 *   the audit trail of what actually went out.
 * - `posts.channel_id` legacy rows and `post_deliveries` cascade together
 *   via their foreign keys, so one DELETE cleans the whole queue entry.
 */
export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const postId = getRouterParam(event, "postId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  try {
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const current = await db.query.posts.findFirst({
      where: and(eq(posts.id, postId), eq(posts.organizationId, organizationId)),
    });
    if (!current)
      throw createError({ statusCode: 404, statusMessage: "Resource not found" });

    if (["publishing", "unknown"].includes(current.status)) {
      throw badRequest(
        "Публикация сейчас отправляется или её результат неизвестен. Сначала проверьте канал, затем удаляйте.",
      );
    }
    if (["published", "cancelled"].includes(current.status)) {
      throw badRequest(
        "Опубликованные и отменённые материалы хранятся как история и удалению не подлежат.",
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(postDeliveries)
        .where(
          and(
            eq(postDeliveries.postId, postId),
            eq(postDeliveries.organizationId, organizationId),
          ),
        );
      await tx
        .delete(posts)
        .where(
          and(eq(posts.id, postId), eq(posts.organizationId, organizationId)),
        );
    });
    await audit(tenant, {
      action: "post.deleted",
      entityType: "post",
      entityId: postId,
      description: `Материал удалён из очереди (был статус «${current.status}»)`,
      requestId: requestId(event),
    });
    return { success: true, id: postId };
  } catch (error) {
    unwrapError(error);
  }
});
