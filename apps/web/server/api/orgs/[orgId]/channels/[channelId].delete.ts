import { and, eq } from "drizzle-orm";
import { channels, createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { requestId } from "../../../../utils/http";

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const channelId = getRouterParam(event, "channelId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  const { db } = createDatabase(getEnv().DATABASE_URL);
  const [updated] = await db.update(channels).set({ status: "disabled", encryptedSecret: null, updatedAt: new Date() })
    .where(and(eq(channels.id, channelId), eq(channels.organizationId, organizationId))).returning();
  if (!updated) throw createError({ statusCode: 404, statusMessage: "Resource not found" });
  await audit(tenant, { action: "channel.disabled", entityType: "channel", entityId: channelId, description: `Канал ${updated.type} отключён`, requestId: requestId(event) });
  return { success: true };
});
