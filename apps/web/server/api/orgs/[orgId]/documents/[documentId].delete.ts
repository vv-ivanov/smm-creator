import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { createDatabase, documents } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { requestId } from "../../../../utils/http";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const documentId = getRouterParam(event, "documentId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const [deleted] = await db.delete(documents).where(and(eq(documents.id, documentId), eq(documents.organizationId, organizationId))).returning();
  if (!deleted) throw createError({ statusCode: 404, statusMessage: "Resource not found" });
  await unlink(join(process.cwd(), "data", "uploads", deleted.storageKey)).catch(() => undefined);
  await audit(tenant, { action: "document.deleted", entityType: "document", entityId: documentId, description: `Документ «${deleted.originalName}» удалён`, requestId: requestId(event) });
  return { success: true };
});
