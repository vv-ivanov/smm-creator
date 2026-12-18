import type { PostStatus } from "@ai-office/contracts";
import { ConflictError } from "./errors";

const transitions: Record<PostStatus, readonly PostStatus[]> = {
  draft: ["review", "scheduled", "cancelled"],
  review: ["draft", "scheduled", "cancelled"],
  scheduled: ["publishing", "draft", "cancelled"],
  publishing: ["published", "failed", "unknown"],
  published: [],
  failed: ["scheduled", "draft", "cancelled"],
  unknown: [],
  cancelled: [],
};

export function allowedPostTransitions(status: PostStatus): readonly PostStatus[] {
  return transitions[status];
}

export function canTransitionPost(from: PostStatus, to: PostStatus): boolean {
  return transitions[from].includes(to);
}

export function assertPostTransition(from: PostStatus, to: PostStatus): void {
  if (!canTransitionPost(from, to)) {
    throw new ConflictError(`Post transition ${from} -> ${to} is not allowed`);
  }
}

export function assertPostEditable(status: PostStatus): void {
  if (status !== "draft") {
    throw new ConflictError("Only draft posts can be edited");
  }
}

export function assertScheduleTime(value: Date, now = new Date()): void {
  if (!Number.isFinite(value.getTime()) || value.getTime() <= now.getTime()) {
    throw new ConflictError("Publication time must be in the future");
  }
}

export { POST_STATUSES } from "@ai-office/contracts";
export type { PostStatus } from "@ai-office/contracts";
