import type { PostDeliveryStatus, PostStatus } from "@ai-office/contracts";

export type InternalPostStatus = PostStatus;
export type InternalPostStatusRow = { status: string };

/**
 * Aggregate rule for the parent post from its delivery outcomes.
 *
 * Delivery statuses are deliberately coarser than post statuses
 * (`pending` instead of `draft/review/scheduled`), so the rollup keeps
 * the parent in `scheduled` while anything is still queued or in flight,
 * and only leaves that state once every delivery has a final outcome.
 * A single `unknown` dominates the parent state because the user must
 * check the channel before any retry, exactly like a legacy post.
 */
export function aggregatePostStatus(
  statuses: readonly string[],
): PostStatus {
  if (statuses.length === 0) return "draft";
  if (statuses.includes("unknown")) return "unknown";
  if (statuses.some((status) => status === "publishing")) return "publishing";
  if (statuses.some((status) => status === "pending")) return "scheduled";
  if (statuses.every((status) => status === "published")) return "published";
  if (statuses.every((status) => status === "cancelled"))
    return "cancelled";
  if (statuses.some((status) => status === "failed")) return "failed";
  return "scheduled";
}

export function asPostStatusAggregate(statuses: readonly string[]): PostStatus {
  return aggregatePostStatus(statuses);
}

/** Delivery rows written by this publisher run (for tests / diagnostics). */
export function affectedDeliveriesOf(
  statuses: readonly PostDeliveryStatus[],
): PostDeliveryStatus[] {
  return [...statuses];
}
