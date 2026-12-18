import { desc, eq } from "drizzle-orm";
import { createDatabase, documents } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  await requireTenant(event, organizationId);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  return db.select({ id: documents.id, originalName: documents.originalName, mimeType: documents.mimeType, sizeBytes: documents.sizeBytes, status: documents.status, createdAt: documents.createdAt })
    .from(documents).where(eq(documents.organizationId, organizationId)).orderBy(desc(documents.createdAt));
});
