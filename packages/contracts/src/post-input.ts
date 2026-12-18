import { z } from "zod";
import { POST_MEDIA_KINDS, type PostMediaKind } from "./post-queue";

const mediaKindsSchema = z
  .array(z.enum(POST_MEDIA_KINDS))
  .min(1)
  .max(3)
  .default(["text"]);

/**
 * Free-text description of the media asset ("о чём изображение/видео").
 * Shown in the composer whenever image or video is ticked, stored on the
 * post, and reused as the default generation prompt so the user never has
 * to retype it on the media panel. Empty when the post is text-only.
 */
export const mediaPromptSchema = z.string().trim().max(2000).default("");

export function resolveMediaPrompt(input: {
  mediaPrompt?: string;
  mediaKinds?: PostMediaKind[];
}): string {
  const prompt = (input.mediaPrompt ?? "").trim();
  if (
    (input.mediaKinds ?? []).includes("image") ||
    (input.mediaKinds ?? []).includes("video")
  ) {
    return prompt;
  }
  return "";
}

/**
 * A post format is a combination of components the user ticked (text,
 * image, video) — any subset of one to three, e.g. ["text", "image"].
 * The text body is always required; `mediaKinds` only describes which
 * additional components the material carries so the composer can enable
 * the networks that accept at least one of them.
 */
export const postInputSchema = z.object({
  body: z.string().trim().min(1).max(50_000),
  // Legacy single-channel field is kept for backward compatibility; the
  // composer sends `channelIds` (all selected networks) instead. Both are
  // normalized server-side into queue deliveries, with `channelIds` winning.
  channelId: z.uuid().nullable().default(null),
  channelIds: z.array(z.uuid()).max(10).default([]),
  mediaKinds: mediaKindsSchema,
  mediaPrompt: mediaPromptSchema,
  // Deprecated single-value alias: kept so older clients keep working.
  // When both are sent, `mediaKinds` wins.
  mediaKind: z.enum(POST_MEDIA_KINDS).optional(),
  version: z.number().int().positive().optional(),
});

export function resolveMediaKinds(input: {
  mediaKinds?: PostMediaKind[];
  mediaKind?: PostMediaKind;
}): PostMediaKind[] {
  if (input.mediaKinds && input.mediaKinds.length > 0) {
    return [...new Set(input.mediaKinds)] as PostMediaKind[];
  }
  if (input.mediaKind) return [input.mediaKind];
  return ["text"];
}

export const aiPostDraftInputSchema = z.object({
  generationId: z.uuid(),
  prompt: z.string().trim().min(3).max(5_000),
  channelId: z.uuid().nullable().default(null),
  channelIds: z.array(z.uuid()).max(10).default([]),
  mediaKinds: mediaKindsSchema,
  mediaPrompt: mediaPromptSchema,
  mediaKind: z.enum(POST_MEDIA_KINDS).optional(),
});
export type AiPostDraftInput = z.infer<typeof aiPostDraftInputSchema>;

export const schedulePostInputSchema = z.object({
  scheduledAt: z.iso.datetime({ offset: true }),
  // When provided, scheduling also replaces the queued channels so the user
  // can plan straight from the composer without a separate save step.
  channelIds: z.array(z.uuid()).max(10).optional(),
  mediaKinds: z.array(z.enum(POST_MEDIA_KINDS)).min(1).max(3).optional(),
  mediaPrompt: z.string().trim().max(2000).optional(),
  version: z.number().int().positive().optional(),
});
