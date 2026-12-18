import { z } from "zod";
import { readValidatedBody } from "h3";
import { verifySocial, verifyTikTok, encryptSecret, EncryptionKeyRing } from "@ai-office/core";
import { channels, createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../../utils/tenant";
import { audit } from "../../../../utils/audit";
import { badRequest, requestId, unwrapError } from "../../../../utils/http";

const inputSchema = z.object({
  type: z.enum(["telegram", "avito", "instagram", "vk", "facebook", "tiktok", "threads"]),
  title: z.string().trim().min(2).max(160),
  externalRef: z.string().trim().min(1).max(160),
  secret: z.string().trim().min(10).max(4096),
});

async function telegramCall(token: string, method: string, params: Record<string, string>) {
  const query = new URLSearchParams(params);
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}?${query}`, { signal: AbortSignal.timeout(10_000) });
  return response.json() as Promise<{ ok: boolean; result?: any; description?: string }>;
}

export default defineEventHandler(async (event) => {
  const organizationId = getRouterParam(event, "orgId")!;
  const tenant = await requireTenant(event, organizationId, ["owner", "admin"]);
  try {
    const input = await readValidatedBody(event, (body) => inputSchema.parse(body));
    if(input.type==="tiktok"){await verifyTikTok(input).catch(()=>{throw badRequest("Проверьте open_id, refresh-токен и приложение TikTok на сервере")})}else if(input.type!=="telegram"){await verifySocial(input).catch(()=>{throw badRequest("Проверьте ID, ключ и доступ к API")})}else{
    const me = await telegramCall(input.secret, "getMe", {});
    if (!me.ok || !me.result?.id) throw badRequest("Telegram token is invalid");
    const membership = await telegramCall(input.secret, "getChatMember", { chat_id: input.externalRef, user_id: String(me.result.id) });
    if (!membership.ok || membership.result?.status !== "administrator" || membership.result?.can_post_messages !== true) {
      throw badRequest("Bot must be a channel administrator with permission to post messages");
    }
    }
    const env = getEnv();
    const id = crypto.randomUUID();
    const keyRing = new EncryptionKeyRing({ currentKeyHex: env.ENCRYPTION_KEY, currentVersion: env.ENCRYPTION_KEY_VERSION, previousKeysJson: env.ENCRYPTION_KEYS_PREVIOUS });
    const encrypted = encryptSecret(input.secret, { organizationId, integrationId: id, purpose: "channel-secret" }, keyRing);
    const { db } = createDatabase(env.DATABASE_URL);
    const [created] = await db.insert(channels).values({ id, organizationId, type: input.type, title: input.title, externalRef: input.externalRef, status: "connected", encryptedSecret: encrypted.ciphertext, keyVersion: encrypted.keyVersion, lastCheckedAt: new Date() }).returning({ id: channels.id, type: channels.type, title: channels.title, status: channels.status });
    await audit(tenant, { action: "channel.connected", entityType: "channel", entityId: id, description: "Доступ к API проверен", requestId: requestId(event) });
    setResponseStatus(event, 201);
    return created;
  } catch (error) { unwrapError(error); }
});
