import { z } from "zod";
import { getEnv } from "@ai-office/config";
import { createDatabase, and, eq, channels } from "@ai-office/db";
import { decryptSecret, EncryptionKeyRing, feedback } from "@ai-office/core";
import { requireTenant } from "../../../../utils/tenant";
export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  const { channelId, reply } = z
    .object({
      channelId: z.uuid(),
      reply: z
        .object({
          id: z.string().min(1).max(200),
          text: z.string().trim().min(2).max(1000),
          confirmed: z.literal(true),
        })
        .optional(),
    })
    .parse(await readBody(event));
  const env = getEnv();
  const { db, pool } = createDatabase(env.DATABASE_URL);
  try {
    const c = await db.query.channels.findFirst({
      where: and(
        eq(channels.organizationId, organizationId),
        eq(channels.id, channelId),
        eq(channels.status, "connected"),
      ),
    });
    if (!c?.externalRef || !c.encryptedSecret || !c.keyVersion)
      throw createError({ statusCode: 404 });
    const secret = decryptSecret(
      c.encryptedSecret,
      c.keyVersion,
      { organizationId, integrationId: channelId, purpose: "channel-secret" },
      new EncryptionKeyRing({
        currentKeyHex: env.ENCRYPTION_KEY,
        currentVersion: env.ENCRYPTION_KEY_VERSION,
        previousKeysJson: env.ENCRYPTION_KEYS_PREVIOUS,
      }),
    );
    const a = { type: c.type, externalRef: c.externalRef, secret };
    const rows = await feedback(a).catch(() => {
      throw createError({ statusCode: 502 });
    });
    if (!reply) return rows;
    if (!rows.some((x) => x.id === reply.id))
      throw createError({ statusCode: 409 });
    const args = [organizationId, channelId, reply.id];
    const lock = await pool.query(
      "insert into app.review_replies(organization_id,channel_id,review_id,actor) values($1,$2,$3,$4) on conflict do nothing",
      [...args, tenant.userId],
    );
    if (!lock.rowCount) throw createError({ statusCode: 409 });
    await feedback(a, { id: reply.id, text: reply.text }).catch(() => {
      throw createError({ statusCode: 502 });
    });
    await pool.query(
      "update app.review_replies set state='sent' where organization_id=$1 and channel_id=$2 and review_id=$3",
      args,
    );
    return rows.filter((x) => x.id !== reply.id);
  } finally {
    await pool.end();
  }
});
