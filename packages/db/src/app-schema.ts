import type {
  ChannelStatus,
  ChannelType,
  OrganizationRole,
  PostDeliveryStatus,
  PostOrigin,
  PostStatus,
  ScenarioType,
  UsageMetric,
} from "@ai-office/contracts";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { member, organization, user } from "./auth-schema";

export const appSchema = pgSchema("app");
const appTable = appSchema.table;
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const organizationId = () =>
  text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

export const organizationSettings = appTable("organization_settings", {
  organizationId: organizationId().primaryKey(),
  demoBusinessUntil: timestamp("demo_business_until",{withTimezone:true}),
  stripeSubscriptionId:text("stripe_subscription_id").unique(),checkoutId: text("checkout_id").unique(), paidUntil: timestamp("paid_until",{withTimezone:true}),
  planCode: text("plan_code").notNull().default("start"),
  timezone: text("timezone").notNull().default("UTC"),
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const aiProfiles = appTable("ai_profiles", {
  organizationId: organizationId().primaryKey(),
  businessName: text("business_name").notNull().default(""),
  niche: text("niche").notNull().default(""),
  description: text("description").notNull().default(""),
  website: text("website").notNull().default(""),
  language: text("language").notNull().default("ru"),
  targetAudience: text("target_audience").notNull().default(""),
  offer: text("offer").notNull().default(""),
  tone: text("tone").notNull().default(""),
  goals: text("goals").notNull().default(""),
  forbiddenTopics: text("forbidden_topics").notNull().default(""),
  companyBrief: text("company_brief").notNull().default(""),
  version: integer("version").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const automationSettings = appTable("automation_settings", {
  organizationId: organizationId().primaryKey(),
  sellerEnabled: boolean("seller_enabled").notNull().default(false),
  sellerMode: text("seller_mode").notNull().default("disabled"),
  sellerGoal: text("seller_goal").notNull().default(""),
  leadAction: text("lead_action").notNull().default(""),
  escalationRules: text("escalation_rules").notNull().default(""),
  followUpLimit: integer("follow_up_limit").notNull().default(0),
  smmEnabled: boolean("smm_enabled").notNull().default(false),
  smmMode: text("smm_mode").notNull().default("approval"),
  postsPerWeek: integer("posts_per_week").notNull().default(3),
  scheduleDays: jsonb("schedule_days").$type<number[]>().notNull().default([1, 3, 5]),
  scheduleStart: text("schedule_start").notNull().default("09:00"),
  scheduleEnd: text("schedule_end").notNull().default("18:00"),
  contentTopics: text("content_topics").notNull().default(""),
  videoEnabled: boolean("video_enabled").notNull().default(false),
  videoLimit: integer("video_limit").notNull().default(0),
  version: integer("version").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const scenarios = appTable(
  "scenarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: organizationId(),
    name: text("name").notNull(),
    type: text("type").$type<ScenarioType>().notNull(),
    goal: text("goal").notNull().default(""),
    instruction: text("instruction").notNull(),
    active: boolean("active").notNull().default(false),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("scenarios_organization_id_idx").on(table.organizationId)],
);

export const channels = appTable(
  "channels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: organizationId(),
    type: text("type").$type<ChannelType>().notNull(),
    externalRef: text("external_ref"),
    title: text("title").notNull().default(""),
    status: text("status").$type<ChannelStatus>().notNull().default("not_connected"),
    encryptedSecret: text("encrypted_secret"),
    keyVersion: integer("key_version"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("channels_organization_id_idx").on(table.organizationId),
    uniqueIndex("channels_organization_id_id_unique").on(table.organizationId, table.id),
  ],
);

export const posts = appTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: organizationId(),
    mediaUrl: text("media_url"), mediaKind: text("media_kind"),
    /**
     * Format combination the user ticked in the composer, e.g.
     * ["text", "image"]. `media_kind` above stays the single media asset
     * actually attached (image/video) for publisher compatibility.
     */
    mediaKinds: jsonb("media_kinds").$type<string[]>().notNull().default(["text"]),
    /**
     * "О чём изображение/видео" — the user's own media description, typed
     * in the composer next to the image/video toggles. Empty string for
     * text-only posts; reused as the default fal.ai generation prompt.
     */
    mediaPrompt: text("media_prompt").notNull().default(""),
    body: text("body").notNull(),
    status: text("status").$type<PostStatus>().notNull().default("draft"),
    origin: text("origin").$type<PostOrigin>().notNull().default("manual"),
    channelId: uuid("channel_id"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    publishingStartedAt: timestamp("publishing_started_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    externalMessageId: text("external_message_id"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    leaseOwner: text("lease_owner"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("posts_organization_status_idx").on(table.organizationId, table.status),
    index("posts_due_idx").on(table.status, table.scheduledAt),
    uniqueIndex("posts_external_message_unique")
      .on(table.organizationId, table.channelId, table.externalMessageId)
      .where(sql`${table.externalMessageId} is not null`),
    foreignKey({
      columns: [table.organizationId, table.channelId],
      foreignColumns: [channels.organizationId, channels.id],
      name: "posts_channel_same_tenant_fk",
    }).onDelete("restrict"),
  ],
);

/**
 * One row per (post, channel) the user picked when composing.
 *
 * `app.posts.channel_id` is kept as a legacy mirror of the first queued
 * channel for old readers, but the queue of record for multi-network posts
 * is this table: each row is delivered (and reported) independently, so a
 * failure in Telegram never blocks VK.
 */
export const postDeliveries = appTable(
  "post_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: organizationId(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "restrict" }),
    status: text("status").$type<PostDeliveryStatus>().notNull().default("pending"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    externalMessageId: text("external_message_id"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    leaseOwner: text("lease_owner"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("post_deliveries_post_idx").on(table.postId),
    index("post_deliveries_org_status_idx").on(table.organizationId, table.status),
    index("post_deliveries_due_idx").on(table.status, table.scheduledAt),
    uniqueIndex("post_deliveries_post_channel_unique").on(table.postId, table.channelId),
    uniqueIndex("post_deliveries_external_message_unique")
      .on(table.organizationId, table.channelId, table.externalMessageId)
      .where(sql`${table.externalMessageId} is not null`),
    foreignKey({
      columns: [table.organizationId, table.channelId],
      foreignColumns: [channels.organizationId, channels.id],
      name: "post_deliveries_channel_same_tenant_fk",
    }).onDelete("restrict"),
  ],
);

export const documents = appTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: organizationId(),
    originalName: text("original_name").notNull(),
    storageKey: text("storage_key").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    status: text("status").notNull().default("stored"),
    createdAt: createdAt(),
  },
  (table) => [index("documents_organization_id_idx").on(table.organizationId)],
);

export const aiRuns = appTable(
  "ai_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: organizationId(),
    status: text("status").notNull(),
    model: text("model"),
    promptVersion: text("prompt_version"),
    input: jsonb("input"),
    output: jsonb("output"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    costUsd: numeric("cost_usd", { precision: 12, scale: 8 }),
    error: text("error"),
    createdAt: createdAt(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [index("ai_runs_organization_id_idx").on(table.organizationId)],
);

export const usageCounters = appTable(
  "usage_counters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: organizationId(),
    metric: text("metric").$type<UsageMetric>().notNull(),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    used: integer("used").notNull().default(0),
    limitValue: integer("limit_value").notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("usage_counters_period_unique").on(table.organizationId, table.metric, table.periodStart),
  ],
);

export const auditEvents = appTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: organizationId(),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    actorType: text("actor_type").notNull().default("user"),
    actorRole: text("actor_role").$type<OrganizationRole>(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    status: text("status").notNull().default("success"),
    description: text("description").notNull(),
    data: jsonb("data"),
    requestId: text("request_id"),
    createdAt: createdAt(),
  },
  (table) => [index("audit_events_organization_created_idx").on(table.organizationId, table.createdAt)],
);

export const appTables = {
  organizationSettings,
  aiProfiles,
  automationSettings,
  scenarios,
  channels,
  posts,
  postDeliveries,
  documents,
  aiRuns,
  usageCounters,
  auditEvents,
};

export { member };
