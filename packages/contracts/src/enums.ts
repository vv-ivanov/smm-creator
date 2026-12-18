export const ORGANIZATION_ROLES = ["owner", "admin", "member"] as const;
export const ADMIN_ROLES = ["owner", "admin"] as const;
export const POST_STATUSES = [
  "draft",
  "review",
  "scheduled",
  "publishing",
  "published",
  "failed",
  "unknown",
  "cancelled",
] as const;
export const POST_ORIGINS = ["manual", "ai"] as const;
export const CHANNEL_TYPES = ["telegram", "avito", "instagram", "vk", "facebook", "tiktok", "threads"] as const;
export const CHANNEL_STATUSES = [
  "unavailable",
  "not_connected",
  "checking",
  "connected",
  "error",
  "disabled",
] as const;
export const SCENARIO_TYPES = ["scheduled_content", "customer_replies", "weekly_report"] as const;
export const USAGE_METRICS = ["ai_replies", "posts", "videos"] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];
export type PostStatus = (typeof POST_STATUSES)[number];
export type PostOrigin = (typeof POST_ORIGINS)[number];
export type ChannelType = (typeof CHANNEL_TYPES)[number];
export type ChannelStatus = (typeof CHANNEL_STATUSES)[number];
export type ScenarioType = (typeof SCENARIO_TYPES)[number];
export type UsageMetric = (typeof USAGE_METRICS)[number];
