import { and, eq } from "drizzle-orm";
import { readValidatedBody } from "h3";
import {
  mediaReady,
  assertPostTransition,
  assertScheduleTime,
} from "@ai-office/core";
import { schedulePostInputSchema } from "@ai-office/contracts";
import { createDatabase, posts } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../../utils/tenant";
import { audit } from "../../../../../utils/audit";
import {
  badRequest,
  conflict,
  requestId,
  unwrapError,
} from "../../../../../utils/http";
import {
  loadPostWithDeliveries,
  loadSelectedChannels,
  resolveStoredChannelIds,
  syncDeliveries,
} from "../../../../../utils/post-queue";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const postId = getRouterParam(event, "postId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  try {
    const input = await readValidatedBody(event, (body) =>
      schedulePostInputSchema.parse(body),
    );
    const scheduledAt = new Date(input.scheduledAt);
    assertScheduleTime(scheduledAt);
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const current = await db.query.posts.findFirst({
      where: and(
        eq(posts.id, postId),
        eq(posts.organizationId, organizationId),
      ),
    });
    if (!current)
      throw createError({
        statusCode: 404,
        statusMessage: "Resource not found",
      });
    // Rescheduling an already-queued post keeps the same transition target;
    // everything else must go through the normal state machine.
    if (current.status !== "scheduled") {
      assertPostTransition(current.status, "scheduled");
    }
    if (input.version !== current.version) throw conflict();

    const storedKinds = (
      Array.isArray(current.mediaKinds) && current.mediaKinds.length > 0
        ? current.mediaKinds
        : current.mediaKind === "image" || current.mediaKind === "video"
          ? ["text", current.mediaKind]
          : ["text"]
    ) as Array<"text" | "image" | "video">;
    const mediaKinds =
      input.mediaKinds && input.mediaKinds.length > 0
        ? input.mediaKinds
        : storedKinds;
    const mediaPrompt =
      input.mediaPrompt !== undefined
        ? input.mediaPrompt.trim()
        : (current.mediaPrompt ?? "");
    const channelIds =
      input.channelIds && input.channelIds.length > 0
        ? [...new Set(input.channelIds)]
        : await resolveStoredChannelIds(db, organizationId, current);
    if (channelIds.length === 0)
      throw badRequest("Select a channel before scheduling");

    const selected = await loadSelectedChannels(
      db,
      organizationId,
      channelIds,
      mediaKinds,
    );

    if (
      selected.some((channel) => channel.type === "threads") &&
      (!current.body.trim() || Array.from(current.body).length > 500)
    ) {
      throw badRequest("Для Threads нужен текст длиной до 500 символов");
    }

    // Instagram pulls a public image or video, while VK uploads the same
    // signed file to the community before creating its wall post. Validate
    // the asset and public-media setup before adding deliveries to the queue.
    const mediaChannels = selected.filter(
      (channel) =>
        channel.type === "instagram" ||
        (channel.type === "vk" &&
          (mediaKinds.includes("image") || mediaKinds.includes("video"))),
    );
    if (mediaChannels.length > 0) {
      const selectedMediaKinds = mediaKinds.filter(
        (kind) => kind === "image" || kind === "video",
      );
      if (
        !current.mediaUrl ||
        !["image", "video"].includes(current.mediaKind ?? "") ||
        !selectedMediaKinds.includes(
          current.mediaKind as "image" | "video",
        )
      )
        throw badRequest(
          "Создайте выбранное изображение или видео перед планированием",
        );
      if (
        mediaChannels.some((channel) => channel.type === "instagram") &&
        current.body.length > 2200
      )
        throw badRequest("Сократите подпись Instagram до 2200 символов");
      if (
        !mediaReady(
          process.env.INSTAGRAM_MEDIA_ORIGIN ?? "",
          process.env.INSTAGRAM_MEDIA_KEY ?? "",
        )
      ) {
        throw badRequest(
          "Для публикации медиа нужен публичный HTTPS-адрес и ключ подписи",
        );
      }
    }

    // TikTok is video-only with a 2200-char title cap and pulls the file
    // from a public URL, so it needs the same signed-media setup (and a
    // configured TikTok app for token refresh) before it can be queued.
    const tiktok = selected.find((channel) => channel.type === "tiktok");
    if (tiktok) {
      if (!current.mediaUrl || current.body.length > 2200)
        throw badRequest(
          "Добавьте видео и сократите заголовок до 2200 символов",
        );
      if (!process.env.TIKTOK_CLIENT_KEY || !process.env.TIKTOK_CLIENT_SECRET)
        throw badRequest("Приложение TikTok не настроено на сервере");
      if (
        !mediaReady(
          process.env.INSTAGRAM_MEDIA_ORIGIN ?? "",
          process.env.INSTAGRAM_MEDIA_KEY ?? "",
        )
      ) {
        throw badRequest(
          "Для TikTok нужен публичный HTTPS-адрес и ключ подписи медиа",
        );
      }
    }

    const [updated] = await db
      .update(posts)
      .set({
        status: "scheduled",
        scheduledAt,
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
      .where(
        and(
          eq(posts.id, postId),
          eq(posts.organizationId, organizationId),
          eq(posts.version, current.version),
        ),
      )
      .returning();
    if (!updated) throw conflict();

    await syncDeliveries(db, organizationId, postId, channelIds, scheduledAt);
    await audit(tenant, {
      action: "post.scheduled",
      entityType: "post",
      entityId: postId,
      description: `Публикация запланирована на ${scheduledAt.toISOString()}`,
      requestId: requestId(event),
    });
    return await loadPostWithDeliveries(db, organizationId, updated);
  } catch (error) {
    unwrapError(error);
  }
});
