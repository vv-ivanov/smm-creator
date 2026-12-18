import { and, eq } from "drizzle-orm";
import { readValidatedBody } from "h3";
import { aiProfileInputSchema } from "@ai-office/contracts";
import {
  aiProfiles,
  createDatabase,
  organizationSettings,
} from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../utils/tenant";
import { factualCompanyBrief } from "../../../utils/company-brief";
import { audit } from "../../../utils/audit";
import { conflict, requestId, unwrapError } from "../../../utils/http";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  try {
    const input = await readValidatedBody(event, (body) =>
      aiProfileInputSchema.parse(body),
    );
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const current = await db.query.aiProfiles.findFirst({
      where: eq(aiProfiles.organizationId, organizationId),
    });
    if (current && input.version !== current.version) throw conflict();
    const values = {
      ...input,
      version: undefined,
      companyBrief: factualCompanyBrief(input),
      updatedAt: new Date(),
    };
    if (current) {
      await db
        .update(aiProfiles)
        .set({ ...values, version: current.version + 1 })
        .where(
          and(
            eq(aiProfiles.organizationId, organizationId),
            eq(aiProfiles.version, current.version),
          ),
        );
    } else {
      await db.insert(aiProfiles).values({ organizationId, ...values });
    }
    await db
      .insert(organizationSettings)
      .values({ organizationId, timezone: input.timezone })
      .onConflictDoUpdate({
        target: organizationSettings.organizationId,
        set: { timezone: input.timezone, updatedAt: new Date() },
      });
    await audit(tenant, {
      action: "business.updated",
      entityType: "ai_profile",
      entityId: organizationId,
      description: "Профиль бизнеса обновлён",
      requestId: requestId(event),
    });
    return {
      success: true,
      version: (current?.version ?? 0) + 1,
      companyBrief: values.companyBrief,
    };
  } catch (error) {
    unwrapError(error);
  }
});
