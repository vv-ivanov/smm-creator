import { desc, eq } from "drizzle-orm";
import { createDatabase, scenarios } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  await requireTenant(event, organizationId);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  return db.select().from(scenarios).where(eq(scenarios.organizationId, organizationId)).orderBy(desc(scenarios.createdAt));
});
