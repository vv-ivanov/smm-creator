import {
  decryptSecret,
  encryptSecret,
  EncryptionKeyRing,
  JOB_NAMES,
  publishSocial,
  mediaReady,
  mediaLink,
  sendTelegramMessage,
} from "@ai-office/core";
import {
  and,
  asc,
  auditEvents,
  channels,
  eq,
  isNull,
  lte,
  or,
  postDeliveries,
  type Database,
  posts,
  sql,
} from "@ai-office/db";
import type { AppEnv } from "@ai-office/config";
import type { PgBossJobs } from "@ai-office/jobs";
import type { Job } from "pg-boss";
import { asPostStatusAggregate } from "./queue-status";

const MAX_DELIVERY_ATTEMPTS = 5;
const DISPATCH_BATCH_SIZE = 50;
const LEASE_DURATION_MS = 360_000;

interface PublishJobData extends Record<string, unknown> {
  postId: string;
  organizationId: string;
  channelId: string;
  deliveryId?: string;
}

interface PublisherDependencies {
  db: Database;
  jobs: PgBossJobs;
  logger: {
    info: (data: Record<string, unknown>, message: string) => void;
    error: (message: string) => void;
  };
  env: AppEnv;
  workerId: string;
  fetcher?: typeof fetch;
  now?: () => Date;
}

function parseJobData(value: unknown): PublishJobData | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (
    typeof data.postId !== "string" ||
    typeof data.organizationId !== "string" ||
    typeof data.channelId !== "string"
  ) {
    return null;
  }
  return {
    postId: data.postId,
    organizationId: data.organizationId,
    channelId: data.channelId,
    ...(typeof data.deliveryId === "string"
      ? { deliveryId: data.deliveryId }
      : {}),
  };
}

export function createPostPublisher(dependencies: PublisherDependencies) {
  const { db, jobs, logger, env, workerId } = dependencies;
  const now = dependencies.now ?? (() => new Date());
  const keyRing = new EncryptionKeyRing({
    currentKeyHex: env.ENCRYPTION_KEY,
    currentVersion: env.ENCRYPTION_KEY_VERSION,
    ...(env.ENCRYPTION_KEYS_PREVIOUS
      ? { previousKeysJson: env.ENCRYPTION_KEYS_PREVIOUS }
      : {}),
  });
  let dispatching = false;

  async function recordEvent(
    organizationId: string,
    postId: string,
    action: string,
    status: string,
    description: string,
  ): Promise<void> {
    await db.insert(auditEvents).values({
      organizationId,
      actorType: "system",
      action,
      entityType: "post",
      entityId: postId,
      status,
      description,
    });
  }

  /**
   * Recomputes the aggregate `posts.status` from its deliveries and writes
   * it back. When no delivery rows exist (legacy post), the aggregate is
   * the single delivery outcome.
   */
  async function rollupPostStatus(
    postId: string,
    organizationId: string,
    fallbackOutcomes: Array<{ status: string }>,
  ): Promise<void> {
    const deliveries = await db
      .select({ status: postDeliveries.status })
      .from(postDeliveries)
      .where(
        and(
          eq(postDeliveries.postId, postId),
          eq(postDeliveries.organizationId, organizationId),
        ),
      );
    const statuses =
      deliveries.length > 0
        ? deliveries.map((row) => row.status)
        : fallbackOutcomes.map((row) => row.status);
    const aggregate = asPostStatusAggregate(statuses);
    await db
      .update(posts)
      .set({
        status: aggregate,
        version: sql`${posts.version} + 1`,
        updatedAt: now(),
      })
      .where(
        and(eq(posts.id, postId), eq(posts.organizationId, organizationId)),
      );
  }

  async function persistRotatedSecret(
    channelId: string,
    organizationId: string,
    newSecret: string,
  ): Promise<void> {
    const encrypted = encryptSecret(
      newSecret,
      { organizationId, integrationId: channelId, purpose: "channel-secret" },
      keyRing,
    );
    await db
      .update(channels)
      .set({
        encryptedSecret: encrypted.ciphertext,
        keyVersion: encrypted.keyVersion,
        updatedAt: now(),
      })
      .where(
        and(
          eq(channels.id, channelId),
          eq(channels.organizationId, organizationId),
        ),
      );
  }

  async function updateDeliveryIfOwned(
    data: PublishJobData,
    values: Partial<typeof postDeliveries.$inferInsert>,
  ): Promise<boolean> {
    if (!data.deliveryId) return false;
    const updated = await db
      .update(postDeliveries)
      .set({
        ...values,
        updatedAt: now(),
      })
      .where(
        and(
          eq(postDeliveries.id, data.deliveryId),
          eq(postDeliveries.organizationId, data.organizationId),
          eq(postDeliveries.status, "publishing"),
          eq(postDeliveries.leaseOwner, workerId),
        ),
      )
      .returning({ id: postDeliveries.id });
    return updated.length === 1;
  }

  async function updateIfOwned(
    data: PublishJobData,
    values: Partial<typeof posts.$inferInsert>,
  ): Promise<boolean> {
    const updated = await db
      .update(posts)
      .set({ ...values, version: sql`${posts.version} + 1`, updatedAt: now() })
      .where(
        and(
          eq(posts.id, data.postId),
          eq(posts.organizationId, data.organizationId),
          eq(posts.channelId, data.channelId),
          eq(posts.status, "publishing"),
          eq(posts.leaseOwner, workerId),
        ),
      )
      .returning({ id: posts.id });
    return updated.length === 1;
  }

  async function failScheduledPost(
    postId: string,
    organizationId: string,
    reason: string,
  ): Promise<void> {
    const updated = await db
      .update(posts)
      .set({
        status: "failed",
        lastError: reason,
        version: sql`${posts.version} + 1`,
        updatedAt: now(),
      })
      .where(
        and(
          eq(posts.id, postId),
          eq(posts.organizationId, organizationId),
          eq(posts.status, "scheduled"),
        ),
      )
      .returning({ id: posts.id });
    if (updated.length === 1) {
      await recordEvent(organizationId, postId, "post.failed", "error", reason);
    }
  }

  async function loadDueDeliveries(currentTime: Date) {
    const due = await db
      .select({
        id: postDeliveries.id,
        postId: postDeliveries.postId,
        organizationId: postDeliveries.organizationId,
        channelId: postDeliveries.channelId,
        attempts: postDeliveries.attempts,
        channelType: channels.type,
        channelStatus: channels.status,
      })
      .from(postDeliveries)
      .leftJoin(
        channels,
        and(
          eq(postDeliveries.channelId, channels.id),
          eq(postDeliveries.organizationId, channels.organizationId),
        ),
      )
      .innerJoin(
        posts,
        and(
          eq(postDeliveries.postId, posts.id),
          eq(postDeliveries.organizationId, posts.organizationId),
        ),
      )
      .where(
        and(
          eq(postDeliveries.status, "pending"),
          eq(posts.status, "scheduled"),
          lte(postDeliveries.scheduledAt, currentTime),
        ),
      )
      .orderBy(asc(postDeliveries.scheduledAt))
      .limit(DISPATCH_BATCH_SIZE);
    return due;
  }

  async function loadDueLegacyPosts(currentTime: Date) {
    const due = await db
      .select({
        id: posts.id,
        organizationId: posts.organizationId,
        channelId: posts.channelId,
        attempts: posts.attempts,
        scheduledAt: posts.scheduledAt,
        channelType: channels.type,
        channelStatus: channels.status,
      })
      .from(posts)
      .leftJoin(
        channels,
        and(
          eq(posts.channelId, channels.id),
          eq(posts.organizationId, channels.organizationId),
        ),
      )
      .where(
        and(eq(posts.status, "scheduled"), lte(posts.scheduledAt, currentTime)),
      )
      .orderBy(asc(posts.scheduledAt))
      .limit(DISPATCH_BATCH_SIZE);

    // Posts with delivery rows are dispatched through the queue above; the
    // legacy scan below only picks up posts that predate the queue, using a
    // NOT EXISTS anti-join so no post is ever queued twice.
    const postIds = due.map((post) => post.id);
    if (postIds.length === 0) return due;
    const queued = await db
      .select({ postId: postDeliveries.postId })
      .from(postDeliveries)
      .where(
        sql`${postDeliveries.postId} IN (${sql.join(
          postIds.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      );
    const queuedPostIds = new Set(queued.map((row) => row.postId));
    return due.filter((post) => !queuedPostIds.has(post.id));
  }

  async function dispatchDuePosts(): Promise<void> {
    if (dispatching) return;
    dispatching = true;
    try {
      const currentTime = now();

      // Expire stale delivery leases first.
      const expiredDeliveries = await db
        .update(postDeliveries)
        .set({
          status: "unknown",
          lastError:
            "Worker stopped before the publication result was saved. Check the channel before retrying.",
          leaseOwner: null,
          leaseUntil: null,
          updatedAt: currentTime,
        })
        .where(
          and(
            eq(postDeliveries.status, "publishing"),
            or(
              isNull(postDeliveries.leaseUntil),
              lte(postDeliveries.leaseUntil, currentTime),
            ),
          ),
        )
        .returning({
          id: postDeliveries.id,
          postId: postDeliveries.postId,
          organizationId: postDeliveries.organizationId,
        });
      for (const delivery of expiredDeliveries) {
        await rollupPostStatus(delivery.postId, delivery.organizationId, [
          { status: "unknown" },
        ]);
        await recordEvent(
          delivery.organizationId,
          delivery.postId,
          "post.unknown",
          "warning",
          "Результат публикации не подтверждён. Проверьте канал перед повторной отправкой.",
        );
      }

      const expired = await db
        .update(posts)
        .set({
          status: "unknown",
          lastError:
            "Worker stopped before the publication result was saved. Check the channel before retrying.",
          leaseOwner: null,
          leaseUntil: null,
          version: sql`${posts.version} + 1`,
          updatedAt: currentTime,
        })
        .where(
          and(
            eq(posts.status, "publishing"),
            or(isNull(posts.leaseUntil), lte(posts.leaseUntil, currentTime)),
          ),
        )
        .returning({ id: posts.id, organizationId: posts.organizationId });
      for (const post of expired) {
        await recordEvent(
          post.organizationId,
          post.id,
          "post.unknown",
          "warning",
          "Результат публикации не подтверждён. Проверьте канал перед повторной отправкой.",
        );
      }

      const dueDeliveries = await loadDueDeliveries(currentTime);
      for (const delivery of dueDeliveries) {
        if (
          !delivery.channelId ||
          ![
            "telegram",
            "vk",
            "instagram",
            "facebook",
            "tiktok",
            "threads",
          ].includes(delivery.channelType ?? "") ||
          delivery.channelStatus !== "connected"
        ) {
          await db
            .update(postDeliveries)
            .set({
              status: "failed",
              lastError: "Площадка публикации отключена или недоступна.",
              updatedAt: currentTime,
            })
            .where(
              and(
                eq(postDeliveries.id, delivery.id),
                eq(postDeliveries.organizationId, delivery.organizationId),
              ),
            );
          await rollupPostStatus(delivery.postId, delivery.organizationId, [
            { status: "failed" },
          ]);
          continue;
        }
        if (delivery.attempts >= MAX_DELIVERY_ATTEMPTS) {
          await db
            .update(postDeliveries)
            .set({
              status: "failed",
              lastError: "Превышено число попыток публикации.",
              updatedAt: currentTime,
            })
            .where(eq(postDeliveries.id, delivery.id));
          await rollupPostStatus(delivery.postId, delivery.organizationId, [
            { status: "failed" },
          ]);
          continue;
        }

        try {
          await jobs.send(
            JOB_NAMES.postPublish,
            {
              postId: delivery.postId,
              organizationId: delivery.organizationId,
              channelId: delivery.channelId,
              deliveryId: delivery.id,
            },
            {
              singletonKey: `delivery:${delivery.id}`,
              retryLimit: 0,
            },
          );
        } catch {
          logger.error("Unable to enqueue scheduled publication");
        }
      }

      const dueLegacy = await loadDueLegacyPosts(currentTime);
      for (const post of dueLegacy) {
        if (
          !post.channelId ||
          ![
            "telegram",
            "vk",
            "instagram",
            "facebook",
            "tiktok",
            "threads",
          ].includes(post.channelType ?? "") ||
          post.channelStatus !== "connected"
        ) {
          await failScheduledPost(
            post.id,
            post.organizationId,
            "Площадка публикации отключена или недоступна.",
          );
          continue;
        }
        if (post.attempts >= MAX_DELIVERY_ATTEMPTS) {
          await failScheduledPost(
            post.id,
            post.organizationId,
            "Превышено число попыток публикации.",
          );
          continue;
        }

        try {
          await jobs.send(
            JOB_NAMES.postPublish,
            {
              postId: post.id,
              organizationId: post.organizationId,
              channelId: post.channelId,
            },
            { singletonKey: `post:${post.id}`, retryLimit: 0 },
          );
        } catch {
          logger.error("Unable to enqueue scheduled publication");
        }
      }
    } finally {
      dispatching = false;
    }
  }

  async function publishDelivery(data: PublishJobData): Promise<void> {
    const currentTime = now();
    const [claimed] = await db
      .update(postDeliveries)
      .set({
        status: "publishing",
        leaseOwner: workerId,
        leaseUntil: new Date(currentTime.getTime() + LEASE_DURATION_MS),
        attempts: sql`${postDeliveries.attempts} + 1`,
        updatedAt: currentTime,
      })
      .where(
        and(
          eq(postDeliveries.id, data.deliveryId!),
          eq(postDeliveries.organizationId, data.organizationId),
          eq(postDeliveries.channelId, data.channelId),
          eq(postDeliveries.status, "pending"),
          lte(postDeliveries.scheduledAt, currentTime),
        ),
      )
      .returning({
        id: postDeliveries.id,
        attempts: postDeliveries.attempts,
      });
    if (!claimed) return;

    const publishDelivery = async (
      status: "published" | "failed" | "unknown",
      values: Partial<typeof postDeliveries.$inferInsert>,
    ): Promise<boolean> => {
      const ok = await updateDeliveryIfOwned(data, {
        ...values,
        status,
        leaseOwner: null,
        leaseUntil: null,
      });
      if (ok) await rollupPostStatus(data.postId, data.organizationId, []);
      return ok;
    };

    try {
      const [post] = await db
        .select({
          body: posts.body,
          mediaUrl: posts.mediaUrl,
          mediaKind: posts.mediaKind,
        })
        .from(posts)
        .where(
          and(
            eq(posts.id, data.postId),
            eq(posts.organizationId, data.organizationId),
          ),
        )
        .limit(1);
      if (!post) {
        await publishDelivery("failed", {
          lastError: "Публикация недоступна.",
        });
        return;
      }
      const channel = await db.query.channels.findFirst({
        where: and(
          eq(channels.id, data.channelId),
          eq(channels.organizationId, data.organizationId),
        ),
      });
      if (
        !channel ||
        ![
          "telegram",
          "vk",
          "instagram",
          "facebook",
          "tiktok",
          "threads",
        ].includes(channel.type) ||
        channel.status !== "connected" ||
        !channel.encryptedSecret ||
        channel.keyVersion === null ||
        !channel.externalRef
      ) {
        await publishDelivery("failed", {
          lastError: "Publication channel is no longer available",
        });
        return;
      }

      let token: string;
      try {
        token = decryptSecret(
          channel.encryptedSecret,
          channel.keyVersion,
          {
            organizationId: data.organizationId,
            integrationId: data.channelId,
            purpose: "channel-secret",
          },
          keyRing,
        );
      } catch {
        await publishDelivery("failed", {
          lastError: "Publication channel credentials could not be decrypted",
        });
        return;
      }

      let media = post.mediaUrl;
      const signedMediaLabel =
        channel.type === "vk"
          ? "VK"
          : channel.type === "tiktok"
            ? "TikTok"
            : channel.type === "facebook"
              ? "Facebook"
              : "Instagram";
      if (
        channel.type === "instagram" ||
        ((channel.type === "vk" ||
          channel.type === "facebook" ||
          channel.type === "tiktok") &&
          post.mediaKind)
      ) {
        const origin = process.env.INSTAGRAM_MEDIA_ORIGIN ?? "",
          key = process.env.INSTAGRAM_MEDIA_KEY ?? "";
        const file = (
          await db.execute(
            sql`select f.run_id from app.generated_files f join app.ai_runs r on r.id=f.run_id and r.organization_id=f.organization_id where f.organization_id=${data.organizationId} and r.input->>'draft'=${data.postId} and r.output->>'url'=${post.mediaUrl} and f.mime=${post.mediaKind === "video" ? "video/mp4" : "image/jpeg"} limit 1`,
          )
        ).rows[0];
        if (!file || !mediaReady(origin, key)) {
          await publishDelivery("failed", {
            lastError: `Для ${signedMediaLabel} нужны сохранённое медиа, публичный HTTPS-адрес и ключ подписи.`,
          });
          return;
        }
        media = mediaLink(String(file.run_id), origin, key);
      }
      const result =
        channel.type !== "telegram"
          ? await publishSocial(
              {
                type: channel.type,
                externalRef: channel.externalRef,
                secret: token,
              },
              post.body,
              media,
              post.mediaKind,
              channel.type === "tiktok"
                ? {
                    onSecretRotated: async (newSecret: string) => {
                      await persistRotatedSecret(
                        data.channelId,
                        data.organizationId,
                        newSecret,
                      );
                    },
                  }
                : undefined,
            )
          : await sendTelegramMessage(
              { token, chatId: channel.externalRef, text: post.body },
              dependencies.fetcher ? { fetcher: dependencies.fetcher } : {},
            );

      if (result.kind === "published") {
        const ok = await publishDelivery("published", {
          externalMessageId: result.messageId,
          publishedAt: now(),
          lastError: null,
        });
        if (ok) {
          await recordEvent(
            data.organizationId,
            data.postId,
            "post.published",
            "success",
            "Публикация отправлена.",
          );
          logger.info(
            { postId: data.postId },
            "Scheduled publication succeeded",
          );
        }
        return;
      }

      if (result.kind === "retry") {
        if (claimed.attempts >= MAX_DELIVERY_ATTEMPTS) {
          await publishDelivery("failed", {
            lastError: "Превышено число повторных попыток Telegram.",
          });
          return;
        }
        const retryAt = new Date(
          now().getTime() + result.retryAfterSeconds * 1_000,
        );
        const ok = await updateDeliveryIfOwned(data, {
          status: "pending",
          scheduledAt: retryAt,
          lastError:
            "Telegram ограничил частоту отправки. Публикация будет повторена.",
          leaseOwner: null,
          leaseUntil: null,
        });
        if (ok) {
          await recordEvent(
            data.organizationId,
            data.postId,
            "post.retry_scheduled",
            "warning",
            `Telegram ограничил частоту отправки. Повтор запланирован через ${result.retryAfterSeconds} сек.`,
          );
        }
        return;
      }

      if (result.kind === "failed") {
        await publishDelivery("failed", { lastError: result.safeError });
        return;
      }

      await publishDelivery("unknown", { lastError: result.safeError });
    } catch {
      await publishDelivery("unknown", {
        lastError:
          "Результат публикации не подтверждён. Проверьте канал перед повторной отправкой.",
      }).catch(() => false);
      logger.error("publication processing failed with an unknown outcome");
    }
  }

  async function publishLegacy(data: PublishJobData): Promise<void> {
    const currentTime = now();
    const [claimed] = await db
      .update(posts)
      .set({
        status: "publishing",
        publishingStartedAt: currentTime,
        leaseOwner: workerId,
        leaseUntil: new Date(currentTime.getTime() + LEASE_DURATION_MS),
        attempts: sql`${posts.attempts} + 1`,
        version: sql`${posts.version} + 1`,
        updatedAt: currentTime,
      })
      .where(
        and(
          eq(posts.id, data.postId),
          eq(posts.organizationId, data.organizationId),
          eq(posts.channelId, data.channelId),
          eq(posts.status, "scheduled"),
          lte(posts.scheduledAt, currentTime),
        ),
      )
      .returning({
        id: posts.id,
        body: posts.body,
        mediaUrl: posts.mediaUrl,
        mediaKind: posts.mediaKind,
        attempts: posts.attempts,
      });

    if (!claimed) return;

    const publishData = { ...data };
    try {
      const channel = await db.query.channels.findFirst({
        where: and(
          eq(channels.id, data.channelId),
          eq(channels.organizationId, data.organizationId),
        ),
      });
      if (
        !channel ||
        ![
          "telegram",
          "vk",
          "instagram",
          "facebook",
          "tiktok",
          "threads",
        ].includes(channel.type) ||
        channel.status !== "connected" ||
        !channel.encryptedSecret ||
        channel.keyVersion === null ||
        !channel.externalRef
      ) {
        const reason = "Publication channel is no longer available";
        if (
          await updateIfOwned(publishData, {
            status: "failed",
            lastError: reason,
            leaseOwner: null,
            leaseUntil: null,
          })
        ) {
          await recordEvent(
            data.organizationId,
            data.postId,
            "post.failed",
            "error",
            reason,
          );
        }
        return;
      }

      let token: string;
      try {
        token = decryptSecret(
          channel.encryptedSecret,
          channel.keyVersion,
          {
            organizationId: data.organizationId,
            integrationId: data.channelId,
            purpose: "channel-secret",
          },
          keyRing,
        );
      } catch {
        const reason = "Publication channel credentials could not be decrypted";
        if (
          await updateIfOwned(publishData, {
            status: "failed",
            lastError: reason,
            leaseOwner: null,
            leaseUntil: null,
          })
        ) {
          await recordEvent(
            data.organizationId,
            data.postId,
            "post.failed",
            "error",
            reason,
          );
        }
        return;
      }

      let media = claimed.mediaUrl;
      const signedMediaLabel =
        channel.type === "vk"
          ? "VK"
          : channel.type === "tiktok"
            ? "TikTok"
            : channel.type === "facebook"
              ? "Facebook"
              : "Instagram";
      if (
        channel.type === "instagram" ||
        ((channel.type === "vk" ||
          channel.type === "facebook" ||
          channel.type === "tiktok") &&
          claimed.mediaKind)
      ) {
        const origin = process.env.INSTAGRAM_MEDIA_ORIGIN ?? "",
          key = process.env.INSTAGRAM_MEDIA_KEY ?? "";
        const file = (
          await db.execute(
            sql`select f.run_id from app.generated_files f join app.ai_runs r on r.id=f.run_id and r.organization_id=f.organization_id where f.organization_id=${data.organizationId} and r.input->>'draft'=${data.postId} and r.output->>'url'=${claimed.mediaUrl} and f.mime=${claimed.mediaKind === "video" ? "video/mp4" : "image/jpeg"} limit 1`,
          )
        ).rows[0];
        if (!file || !mediaReady(origin, key)) {
          const reason = `Для ${signedMediaLabel} нужны сохранённое медиа, публичный HTTPS-адрес и ключ подписи.`;
          if (
            await updateIfOwned(data, {
              status: "failed",
              lastError: reason,
              leaseOwner: null,
              leaseUntil: null,
            })
          )
            await recordEvent(
              data.organizationId,
              data.postId,
              "post.failed",
              "error",
              reason,
            );
          return;
        }
        media = mediaLink(String(file.run_id), origin, key);
      }
      const result =
        channel.type !== "telegram"
          ? await publishSocial(
              {
                type: channel.type,
                externalRef: channel.externalRef,
                secret: token,
              },
              claimed.body,
              media,
              claimed.mediaKind,
              channel.type === "tiktok"
                ? {
                    onSecretRotated: async (newSecret: string) => {
                      await persistRotatedSecret(
                        data.channelId,
                        data.organizationId,
                        newSecret,
                      );
                    },
                  }
                : undefined,
            )
          : await sendTelegramMessage(
              { token, chatId: channel.externalRef, text: claimed.body },
              dependencies.fetcher ? { fetcher: dependencies.fetcher } : {},
            );

      if (result.kind === "published") {
        const updated = await updateIfOwned(publishData, {
          status: "published",
          externalMessageId: result.messageId,
          publishedAt: now(),
          lastError: null,
          leaseOwner: null,
          leaseUntil: null,
        });
        if (updated) {
          await recordEvent(
            data.organizationId,
            data.postId,
            "post.published",
            "success",
            "Публикация отправлена.",
          );
          logger.info(
            { postId: data.postId },
            "Scheduled publication succeeded",
          );
        }
        return;
      }

      if (result.kind === "retry") {
        if (claimed.attempts >= MAX_DELIVERY_ATTEMPTS) {
          const reason = "Превышено число повторных попыток Telegram.";
          if (
            await updateIfOwned(publishData, {
              status: "failed",
              lastError: reason,
              leaseOwner: null,
              leaseUntil: null,
            })
          ) {
            await recordEvent(
              data.organizationId,
              data.postId,
              "post.failed",
              "error",
              reason,
            );
          }
          return;
        }
        const retryAt = new Date(
          now().getTime() + result.retryAfterSeconds * 1_000,
        );
        if (
          await updateIfOwned(publishData, {
            status: "scheduled",
            scheduledAt: retryAt,
            lastError:
              "Telegram ограничил частоту отправки. Публикация будет повторена.",
            leaseOwner: null,
            leaseUntil: null,
          })
        ) {
          await recordEvent(
            data.organizationId,
            data.postId,
            "post.retry_scheduled",
            "warning",
            `Telegram ограничил частоту отправки. Повтор запланирован через ${result.retryAfterSeconds} сек.`,
          );
        }
        return;
      }

      if (result.kind === "failed") {
        if (
          await updateIfOwned(publishData, {
            status: "failed",
            lastError: result.safeError,
            leaseOwner: null,
            leaseUntil: null,
          })
        ) {
          await recordEvent(
            data.organizationId,
            data.postId,
            "post.failed",
            "error",
            result.safeError,
          );
        }
        return;
      }

      if (
        await updateIfOwned(publishData, {
          status: "unknown",
          lastError: result.safeError,
          leaseOwner: null,
          leaseUntil: null,
        })
      ) {
        await recordEvent(
          data.organizationId,
          data.postId,
          "post.unknown",
          "warning",
          "Результат отправки не подтверждён. Проверьте канал перед повторной отправкой.",
        );
      }
    } catch {
      if (
        await updateIfOwned(publishData, {
          status: "unknown",
          lastError:
            "Результат публикации не подтверждён. Проверьте канал перед повторной отправкой.",
          leaseOwner: null,
          leaseUntil: null,
        }).catch(() => false)
      ) {
        await recordEvent(
          data.organizationId,
          data.postId,
          "post.unknown",
          "warning",
          "Результат публикации не подтверждён. Проверьте канал перед повторной отправкой.",
        ).catch(() => undefined);
      }
      logger.error("publication processing failed with an unknown outcome");
    }
  }

  async function publish(data: PublishJobData): Promise<void> {
    if (data.deliveryId) {
      await publishDelivery(data);
      return;
    }
    await publishLegacy(data);
  }

  return {
    async register(): Promise<void> {
      await jobs.createQueue(JOB_NAMES.postPublish);
      await jobs.work(
        JOB_NAMES.postPublish,
        async (batch: Job<Record<string, unknown>>[]) => {
          for (const job of batch) {
            const data = parseJobData(job.data);
            if (!data) {
              logger.error("Received a publication job with invalid data");
              continue;
            }
            await publish(data);
          }
        },
      );
    },
    dispatchDuePosts,
  };
}
