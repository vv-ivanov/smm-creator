import { desc, eq } from "drizzle-orm";
import { auditEvents, createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../utils/tenant";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  await requireTenant(event, organizationId, ["owner", "admin"]);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  return db.select().from(auditEvents).where(eq(auditEvents.organizationId, organizationId)).orderBy(desc(auditEvents.createdAt)).limit(100);
});
