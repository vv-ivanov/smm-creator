import { z } from "zod";
import {
  CHANNEL_TYPES,
  POST_STATUSES,
  SCENARIO_TYPES,
  USAGE_METRICS,
} from "./enums";
import { timeZoneSchema } from "./onboarding";

const optionalText = (max: number) => z.string().trim().max(max).default("");

export const aiProfileInputSchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  niche: optionalText(160),
  description: optionalText(5000),
  website: z.union([z.url(), z.literal("")]).default(""),
  language: z.string().trim().min(2).max(20).default("ru"),
  timezone: timeZoneSchema,
  targetAudience: optionalText(3000),
  offer: optionalText(3000),
  tone: optionalText(1000),
  goals: optionalText(3000),
  forbiddenTopics: optionalText(3000),
  version: z.number().int().positive().optional(),
});

export const automationSettingsInputSchema = z
  .object({
    sellerEnabled: z.boolean().default(false),
    sellerMode: z.enum(["drafts", "safe_auto", "disabled"]).default("disabled"),
    sellerGoal: optionalText(3000),
    leadAction: optionalText(1000),
    escalationRules: optionalText(3000),
    followUpLimit: z.number().int().min(0).max(20).default(0),
    smmEnabled: z.boolean().default(false),
    smmMode: z.enum(["approval", "auto", "disabled"]).default("approval"),
    postsPerWeek: z.number().int().min(1).max(50).default(3),
    scheduleDays: z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .default([1, 3, 5]),
    scheduleStart: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .default("09:00"),
    scheduleEnd: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .default("18:00"),
    contentTopics: optionalText(3000),
    videoEnabled: z.boolean().default(false),
    videoLimit: z.number().int().min(0).max(100).default(0),
    version: z.number().int().positive().optional(),
  })
  .superRefine((value, context) => {
    if (
      value.sellerMode === "safe_auto" &&
      value.escalationRules.length === 0
    ) {
      context.addIssue({
        code: "custom",
        path: ["escalationRules"],
        message: "Escalation rules are required for safe automatic replies",
      });
    }
    if (value.scheduleStart >= value.scheduleEnd) {
      context.addIssue({
        code: "custom",
        path: ["scheduleEnd"],
        message: "Schedule end must be after schedule start",
      });
    }
  });

export const scenarioInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  type: z.enum(SCENARIO_TYPES),
  goal: optionalText(3000),
  instruction: z.string().trim().min(1).max(20_000),
  active: z.boolean().default(false),
  version: z.number().int().positive().optional(),
});



export const reviewTestInputSchema = z.object({
  testSessionId: z.uuid(),
  turnId: z.uuid(),
  platform: z.enum(["avito", "vk"]),
  instruction: z.string().trim().min(3).max(4_000),
  customerMessage: z.string().trim().min(1).max(2_000),
  history: z
    .array(
      z.object({
        role: z.enum(["customer", "assistant"]),
        content: z.string().trim().min(1).max(2_000),
      }),
    )
    .max(6)
    .default([]),
});
export type ReviewTestInput = z.infer<typeof reviewTestInputSchema>;


export const resolveUnknownPostInputSchema = z.discriminatedUnion(
  "resolution",
  [
    z.object({
      resolution: z.literal("published"),
      externalMessageId: z.string().trim().min(1).max(160),
      version: z.number().int().positive(),
    }),
    z.object({
      resolution: z.literal("retry"),
      confirmNotPublished: z.literal(true),
      version: z.number().int().positive(),
    }),
  ],
);

export const usageItemSchema = z.object({
  metric: z.enum(USAGE_METRICS),
  used: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
});

export const overviewSchema = z.object({
  organization: z.object({ id: z.string(), name: z.string() }),
  onboardingCompleted: z.boolean(),
  counts: z.object({
    activeScenarios: z.number().int().nonnegative(),
    scheduledPosts: z.number().int().nonnegative(),
    connectedChannels: z.number().int().nonnegative(),
  }),
  usage: z.array(usageItemSchema),
  recentEvents: z.array(
    z.object({
      id: z.string(),
      action: z.string(),
      status: z.string(),
      description: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export const channelTypesSchema = z.enum(CHANNEL_TYPES);
export const postStatusSchema = z.enum(POST_STATUSES);

export type AiProfileInput = z.infer<typeof aiProfileInputSchema>;
export type AutomationSettingsInput = z.infer<
  typeof automationSettingsInputSchema
>;
export type ScenarioInput = z.infer<typeof scenarioInputSchema>;
export type Overview = z.infer<typeof overviewSchema>;
