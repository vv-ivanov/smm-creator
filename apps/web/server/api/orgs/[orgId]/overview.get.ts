import { and, desc, eq, sql } from "drizzle-orm";
import { auditEvents, channels, createDatabase, organization, organizationSettings, posts, scenarios, usageCounters } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../utils/tenant";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  await requireTenant(event, organizationId);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const [org, settings, scenarioCount, postCount, channelCount, usage, recentEvents] = await Promise.all([
    db.query.organization.findFirst({ where: eq(organization.id, organizationId) }),
    db.query.organizationSettings.findFirst({ where: eq(organizationSettings.organizationId, organizationId) }),
    db.select({ value: sql<number>`count(*)::int` }).from(scenarios).where(and(eq(scenarios.organizationId, organizationId), eq(scenarios.active, true))),
    db.select({ value: sql<number>`count(*)::int` }).from(posts).where(and(eq(posts.organizationId, organizationId), eq(posts.status, "scheduled"))),
    db.select({ value: sql<number>`count(*)::int` }).from(channels).where(and(eq(channels.organizationId, organizationId), eq(channels.status, "connected"))),
    db.select().from(usageCounters).where(eq(usageCounters.organizationId, organizationId)),
    db.select().from(auditEvents).where(eq(auditEvents.organizationId, organizationId)).orderBy(desc(auditEvents.createdAt)).limit(8),
  ]);
  return {
    organization: { id: organizationId, name: org?.name ?? "Организация" },
    onboardingCompleted: settings?.onboardingCompleted ?? false,
    counts: { activeScenarios: scenarioCount[0]?.value ?? 0, scheduledPosts: postCount[0]?.value ?? 0, connectedChannels: channelCount[0]?.value ?? 0 },
    usage: usage.map((item) => ({ metric: item.metric, used: item.used, limit: item.limitValue })),
    recentEvents: recentEvents.map((item) => ({ id: item.id, action: item.action, status: item.status, description: item.description, createdAt: item.createdAt.toISOString() })),
  };
});
