import { desc, eq } from "drizzle-orm";
import { channels, createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  await requireTenant(event, organizationId);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const rows = await db.select({ id: channels.id, type: channels.type, title: channels.title, externalRef: channels.externalRef, status: channels.status, lastCheckedAt: channels.lastCheckedAt, createdAt: channels.createdAt })
    .from(channels).where(eq(channels.organizationId, organizationId)).orderBy(desc(channels.createdAt));
  return rows;
});
