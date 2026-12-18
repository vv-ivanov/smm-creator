import { readValidatedBody } from "h3";
import { scenarioInputSchema } from "@ai-office/contracts";
import { createDatabase, scenarios } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { requestId, unwrapError } from "../../../../utils/http";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  try {
    const input = await readValidatedBody(event, (body) => scenarioInputSchema.parse(body));
    const { db } = createDatabase(getEnv().DATABASE_URL);
    const [created] = await db.insert(scenarios).values({ ...input, version: undefined, organizationId }).returning();
    if (!created) throw createError({ statusCode: 500, statusMessage: "Scenario was not created" });
    await audit(tenant, { action: "scenario.created", entityType: "scenario", entityId: created.id, description: `Сценарий «${created.name}» создан`, requestId: requestId(event) });
    setResponseStatus(event, 201);
    return created;
  } catch (error) { unwrapError(error); }
});
