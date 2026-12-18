import { and, eq } from "drizzle-orm";
import {
  channelRequiresMedia,
  channelSupportsCombination,
  type PostMediaKind,
} from "@ai-office/contracts";
import { channels, type Database, postDeliveries, posts } from "@ai-office/db";
import { badRequest } from "./http";

export const PUBLISHABLE_CHANNEL_TYPES = ["telegram", "vk", "instagram", "facebook", "tiktok", "threads"] as const;

/**
 * Normalizes the legacy single-channel field and the new multi-select into
 * one deduplicated list. `channelIds` wins when it is non-empty.
 */
export function resolveChannelIds(input: {
  channelId?: string | null;
  channelIds?: string[];
}): string[] {
  if (input.channelIds && input.channelIds.length > 0) {
    return [...new Set(input.channelIds)];
  }
  return input.channelId ? [input.channelId] : [];
}

export interface ResolvedChannel {
  id: string;
  type: string;
  status: string;
}

/**
 * Loads the requested channels for the organization and rejects anything
 * that cannot receive the chosen format combination, so the queue never
 * contains a delivery the publisher would refuse later. A channel is
 * usable when it accepts at least one selected component (text, image
 * or video).
 */
export async function loadSelectedChannels(
  db: Database,
  organizationId: string,
  channelIds: string[],
  mediaKinds: readonly PostMediaKind[],
): Promise<ResolvedChannel[]> {
  if (channelIds.length === 0) return [];
  const all = await db
    .select({
      id: channels.id,
      type: channels.type,
      status: channels.status,
    })
    .from(channels)
    .where(eq(channels.organizationId, organizationId));

  const byId = new Map(all.map((row) => [row.id, row]));
  const resolved: ResolvedChannel[] = [];
  for (const id of channelIds) {
    const channel = byId.get(id);
    if (!channel) throw badRequest("Выберите подключённый канал.");
    if (!(PUBLISHABLE_CHANNEL_TYPES as readonly string[]).includes(channel.type)) {
      throw badRequest("Этот канал только для отзывов.");
    }
    if (channel.status !== "connected") {
      throw badRequest("Канал ещё не подключён.");
    }
    if (!channelSupportsCombination(channel.type, mediaKinds)) {
      throw badRequest(
        `Сеть ${channel.type} не поддерживает выбранный формат (${mediaKinds.join(" + ")}).`,
      );
    }
    resolved.push({ id: channel.id, type: channel.type, status: channel.status });
  }
  return resolved;
}

/**
 * Mirrors the desired channel list into `post_deliveries`. Pending rows for
 * removed channels are deleted; rows for new channels are inserted as
 * `pending`. `scheduledAt` is stamped when the post is being scheduled so
 * the worker sees the same time in both places.
 */
export async function syncDeliveries(
  db: Database,
  organizationId: string,
  postId: string,
  channelIds: string[],
  scheduledAt: Date | null,
): Promise<void> {
  const existing = await db
    .select({ channelId: postDeliveries.channelId })
    .from(postDeliveries)
    .where(
      and(
        eq(postDeliveries.postId, postId),
        eq(postDeliveries.organizationId, organizationId),
      ),
    );
  const existingIds = new Set(existing.map((row) => row.channelId));
  const wanted = new Set(channelIds);

  for (const id of existingIds) {
    if (!wanted.has(id)) {
      await db
        .delete(postDeliveries)
        .where(
          and(
            eq(postDeliveries.postId, postId),
            eq(postDeliveries.channelId, id),
            eq(postDeliveries.organizationId, organizationId),
          ),
        );
    }
  }
  for (const id of wanted) {
    if (!existingIds.has(id)) {
      await db.insert(postDeliveries).values({
        organizationId,
        postId,
        channelId: id,
        status: scheduledAt ? "pending" : "pending",
        scheduledAt,
      });
    } else if (scheduledAt) {
      await db
        .update(postDeliveries)
        .set({ scheduledAt, updatedAt: new Date() })
        .where(
          and(
            eq(postDeliveries.postId, postId),
            eq(postDeliveries.channelId, id),
            eq(postDeliveries.organizationId, organizationId),
          ),
        );
    }
  }
}

export function postWithDeliveries<T extends Record<string, unknown>>(
  post: T,
  deliveries: Array<{
    id: string;
    channelId: string;
    channelType: string;
    status: string;
    scheduledAt: string | Date | null;
    publishedAt: string | Date | null;
    lastError: string | null;
  }>,
): T & {
  deliveries: Array<{
    id: string;
    channelId: string;
    channelType: string;
    status: string;
    scheduledAt: string | null;
    publishedAt: string | null;
    lastError: string | null;
  }>;
} {
  return {
    ...post,
    deliveries: deliveries.map((delivery) => ({
      id: delivery.id,
      channelId: delivery.channelId,
      channelType: delivery.channelType,
      status: delivery.status,
      scheduledAt:
        delivery.scheduledAt instanceof Date
          ? delivery.scheduledAt.toISOString()
          : delivery.scheduledAt,
      publishedAt:
        delivery.publishedAt instanceof Date
          ? delivery.publishedAt.toISOString()
          : delivery.publishedAt,
      lastError: delivery.lastError,
    })),
  };
}

export async function loadPostWithDeliveries(
  db: Database,
  organizationId: string,
  post: typeof posts.$inferSelect,
) {
  const rows = await db
    .select({
      id: postDeliveries.id,
      channelId: postDeliveries.channelId,
      channelType: channels.type,
      status: postDeliveries.status,
      scheduledAt: postDeliveries.scheduledAt,
      publishedAt: postDeliveries.publishedAt,
      lastError: postDeliveries.lastError,
    })
    .from(postDeliveries)
    .leftJoin(
      channels,
      and(
        eq(postDeliveries.channelId, channels.id),
        eq(postDeliveries.organizationId, channels.organizationId),
      ),
    )
    .where(
      and(
        eq(postDeliveries.postId, post.id),
        eq(postDeliveries.organizationId, organizationId),
      ),
    );

  // Legacy posts written before the queue existed carry only
  // `posts.channel_id`; surface them as a single pending delivery so the
  // UI and the worker treat every post the same way.
  const deliveries =
    rows.length > 0
      ? rows.map((row) => ({
          ...row,
          channelType: row.channelType ?? "telegram",
        }))
      : post.channelId
        ? [
            {
              id: `legacy:${post.id}`,
              channelId: post.channelId,
              channelType: "telegram",
              status: "pending",
              scheduledAt: post.scheduledAt,
              publishedAt: post.publishedAt,
              lastError: post.lastError,
            },
          ]
        : [];

  return postWithDeliveries(post, deliveries);
}

/**
 * Channels selected for a post at schedule time: the explicit list wins,
 * otherwise the stored queue (or the legacy single channel) is used.
 */
export async function resolveStoredChannelIds(
  db: Database,
  organizationId: string,
  post: typeof posts.$inferSelect,
): Promise<string[]> {
  const rows = await db
    .select({ channelId: postDeliveries.channelId })
    .from(postDeliveries)
    .where(
      and(
        eq(postDeliveries.postId, post.id),
        eq(postDeliveries.organizationId, organizationId),
      ),
    );
  if (rows.length > 0) return rows.map((row) => row.channelId);
  return post.channelId ? [post.channelId] : [];
}

export { channelRequiresMedia };
