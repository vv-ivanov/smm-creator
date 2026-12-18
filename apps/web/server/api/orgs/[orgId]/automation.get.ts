import { eq } from "drizzle-orm";
import { automationSettingsInputSchema } from "@ai-office/contracts";
import { automationSettings, createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../utils/tenant";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  await requireTenant(event, organizationId);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const current = await db.query.automationSettings.findFirst({ where: eq(automationSettings.organizationId, organizationId) });
  if (!current) return { ...automationSettingsInputSchema.parse({}), version: 1 };
  return {
    sellerEnabled: current.sellerEnabled,
    sellerMode: current.sellerMode,
    sellerGoal: current.sellerGoal,
    leadAction: current.leadAction,
    escalationRules: current.escalationRules,
    followUpLimit: current.followUpLimit,
    smmEnabled: current.smmEnabled,
    smmMode: current.smmMode,
    postsPerWeek: current.postsPerWeek,
    scheduleDays: current.scheduleDays,
    scheduleStart: current.scheduleStart,
    scheduleEnd: current.scheduleEnd,
    contentTopics: current.contentTopics,
    videoEnabled: current.videoEnabled,
    videoLimit: current.videoLimit,
    version: current.version,
  };
});
