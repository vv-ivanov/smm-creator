import { and, eq } from "drizzle-orm";
import { readValidatedBody } from "h3";
import { automationSettingsInputSchema } from "@ai-office/contracts";
import { automationSettings, createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../utils/tenant";
import { audit } from "../../../utils/audit";
import { conflict, requestId, unwrapError } from "../../../utils/http";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  try {
    const input = await readValidatedBody(event, (body) => automationSettingsInputSchema.parse(body));
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const current = await db.query.automationSettings.findFirst({ where: eq(automationSettings.organizationId, organizationId) });
    if (current && input.version !== current.version) throw conflict();
    const values = { ...input, version: undefined, updatedAt: new Date() };
    if (current) {
      await db.update(automationSettings).set({ ...values, version: current.version + 1 })
        .where(and(eq(automationSettings.organizationId, organizationId), eq(automationSettings.version, current.version)));
    } else {
      await db.insert(automationSettings).values({ organizationId, ...values });
    }
    await audit(tenant, { action: "automation.updated", entityType: "automation_settings", entityId: organizationId, description: "Настройки автоматизации обновлены", requestId: requestId(event) });
    return { success: true };
  } catch (error) { unwrapError(error); }
});
