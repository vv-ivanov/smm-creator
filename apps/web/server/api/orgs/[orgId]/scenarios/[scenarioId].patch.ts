import { and, eq } from "drizzle-orm";
import { readValidatedBody } from "h3";
import { scenarioInputSchema } from "@ai-office/contracts";
import { createDatabase, scenarios } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { conflict, requestId, unwrapError } from "../../../../utils/http";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const scenarioId = getRouterParam(event, "scenarioId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  try {
    const input = await readValidatedBody(event, (body) => scenarioInputSchema.parse(body));
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const current = await db.query.scenarios.findFirst({ where: and(eq(scenarios.id, scenarioId), eq(scenarios.organizationId, organizationId)) });
    if (!current) throw createError({ statusCode: 404, statusMessage: "Resource not found" });
    if (input.version !== current.version) throw conflict();
    const [updated] = await db.update(scenarios).set({ ...input, version: current.version + 1, updatedAt: new Date() })
      .where(and(eq(scenarios.id, scenarioId), eq(scenarios.organizationId, organizationId), eq(scenarios.version, current.version))).returning();
    if (!updated) throw createError({ statusCode: 409, statusMessage: "Resource state conflict" });
    await audit(tenant, { action: "scenario.updated", entityType: "scenario", entityId: scenarioId, description: `Сценарий «${updated.name}» обновлён`, requestId: requestId(event) });
    return updated;
  } catch (error) { unwrapError(error); }
});
