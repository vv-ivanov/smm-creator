import { and, eq } from "drizzle-orm";
import { createDatabase, scenarios } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { requestId } from "../../../../utils/http";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const scenarioId = getRouterParam(event, "scenarioId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const [deleted] = await db.delete(scenarios).where(and(eq(scenarios.id, scenarioId), eq(scenarios.organizationId, organizationId))).returning();
  if (!deleted) throw createError({ statusCode: 404, statusMessage: "Resource not found" });
  await audit(tenant, { action: "scenario.deleted", entityType: "scenario", entityId: scenarioId, description: `Сценарий «${deleted.name}» удалён`, requestId: requestId(event) });
  return { success: true };
});
