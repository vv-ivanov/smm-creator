import { z } from "zod";
import { CHANNEL_TYPES } from "./enums";

export const POST_MEDIA_KINDS = ["text", "image", "video"] as const;
export type PostMediaKind = (typeof POST_MEDIA_KINDS)[number];

export const POST_DELIVERY_STATUSES = [
  "pending",
  "publishing",
  "published",
  "failed",
  "unknown",
  "cancelled",
] as const;
export type PostDeliveryStatus = (typeof POST_DELIVERY_STATUSES)[number];

export const postMediaKindSchema = z.enum(POST_MEDIA_KINDS);
export const postDeliveryStatusSchema = z.enum(POST_DELIVERY_STATUSES);

/**
 * Which content a channel can actually publish today.
 *
 * A post's format is a *combination* of components (text, image, video):
 * the composer lets the user tick several at once, e.g. text+image or
 * text+video. A channel is available when it can accept at least one of
 * the selected components. Instagram and VK need a generated media asset
 * before a post with an image or video can be scheduled.
 *
 * - text: Telegram/VK accept a text body. Instagram is media-first, so a
 *   pure text post (no image/video ticked) keeps it disabled.
 * - image: VK uploads a JPEG to the community wall; Instagram requires an
 *   image URL.
 * - video: Instagram Reels; VK uploads an MP4 to the community wall.
 *
 * The composer uses these rules to disable network buttons that cannot
 * accept the chosen combination, instead of failing at publish time.
 */
export const CHANNEL_CONTENT_CAPABILITIES: Record<
  (typeof CHANNEL_TYPES)[number],
  { text: boolean; image: boolean; video: boolean; mediaRequired: boolean }
> = {
  telegram: { text: true, image: false, video: false, mediaRequired: false },
  vk: { text: true, image: true, video: true, mediaRequired: false },
  instagram: { text: false, image: true, video: true, mediaRequired: true },
  facebook: { text: true, image: true, video: true, mediaRequired: false },
  threads: { text: true, image: false, video: false, mediaRequired: false },
  tiktok: { text: false, image: false, video: true, mediaRequired: true },
  avito: { text: false, image: false, video: false, mediaRequired: false },
};

export type ChannelContentCapability =
  keyof typeof CHANNEL_CONTENT_CAPABILITIES;

export function channelSupportsMedia(
  channelType: string,
  mediaKind: PostMediaKind,
): boolean {
  const capability =
    CHANNEL_CONTENT_CAPABILITIES[channelType as ChannelContentCapability];
  if (!capability) return false;
  return mediaKind === "text" ? capability.text : capability[mediaKind];
}

/**
 * Whether a channel can receive a post whose selected components are
 * `mediaKinds`. The channel is usable when it accepts at least one of the
 * components — e.g. {text, image} works for Telegram (text part) and for
 * Instagram (image part), while pure {text} leaves Instagram disabled.
 */
export function channelSupportsCombination(
  channelType: string,
  mediaKinds: readonly PostMediaKind[],
): boolean {
  if (mediaKinds.length === 0) return false;
  return mediaKinds.some((kind) => channelSupportsMedia(channelType, kind));
}

export function channelRequiresMedia(channelType: string): boolean {
  const capability =
    CHANNEL_CONTENT_CAPABILITIES[channelType as ChannelContentCapability];
  return Boolean(capability?.mediaRequired);
}
