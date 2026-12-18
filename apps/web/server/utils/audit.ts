import { auditEvents, createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import type { Tenant } from "./tenant";

export async function audit(
  tenant: Tenant,
  input: { action: string; entityType: string; entityId?: string; description: string; status?: string; requestId?: string },
) {
  const { db } = createDatabase(getEnv().DATABASE_URL);
  await db.insert(auditEvents).values({
    organizationId: tenant.organizationId,
    actorUserId: tenant.userId,
    actorRole: tenant.role,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    description: input.description.slice(0, 1000),
    status: input.status ?? "success",
    requestId: input.requestId,
  });
}
