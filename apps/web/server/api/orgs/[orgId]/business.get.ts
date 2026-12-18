import { eq } from "drizzle-orm";
import {
  aiProfiles,
  createDatabase,
  organization,
  organizationSettings,
} from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../utils/tenant";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  await requireTenant(event, organizationId);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const [profile, settings, org] = await Promise.all([
    db.query.aiProfiles.findFirst({
      where: eq(aiProfiles.organizationId, organizationId),
    }),
    db.query.organizationSettings.findFirst({
      where: eq(organizationSettings.organizationId, organizationId),
    }),
    db.query.organization.findFirst({
      where: eq(organization.id, organizationId),
    }),
  ]);
  return {
    businessName: profile?.businessName ?? org?.name ?? "",
    niche: profile?.niche ?? "",
    description: profile?.description ?? "",
    website: profile?.website ?? "",
    language: profile?.language ?? "ru",
    timezone: settings?.timezone ?? "Europe/Moscow",
    targetAudience: profile?.targetAudience ?? "",
    offer: profile?.offer ?? "",
    tone: profile?.tone ?? "",
    goals: profile?.goals ?? "",
    forbiddenTopics: profile?.forbiddenTopics ?? "",
    companyBrief: profile?.companyBrief ?? "",
    version: profile?.version ?? 1,
  };
});
