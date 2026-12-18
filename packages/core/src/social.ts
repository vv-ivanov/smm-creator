type Account = { type: string; externalRef: string; secret: string };
const av = "https://api.avito.ru/ratings/v1/";
const graph = "https://graph.facebook.com/v25.0/";
const threadsApi = "https://graph.threads.net/v1.0/";
const tiktokApi = "https://open.tiktokapis.com/v2/";
async function call(
  url: string,
  headers: Record<string, string>,
  data?: Record<string, unknown>,
  form = false,
) {
  const r = await fetch(url, {
    headers: {
      ...headers,
      ...(data && !form ? { "Content-Type": "application/json" } : {}),
    },
    redirect: "error",
    signal: AbortSignal.timeout(9000),
    ...(data
      ? {
          method: "POST",
          body: form
            ? new URLSearchParams(data as Record<string, string>)
            : JSON.stringify(data),
        }
      : {}),
  });
  if (!r.ok) throw new Error("provider " + r.status);
  if (r.status === 204) return { empty: true } as Record<string, any>;
  const j = (await r.json()) as Record<string, any>;
  if (j.error) throw new Error("provider error");
  return j;
}
function vk(method: string, a: Account, data: Record<string, string>) {
  return call(
    "https://api.vk.com/method/" + method,
    {},
    { ...data, v: "5.199", access_token: a.secret },
    true,
  );
}

const MAX_SOCIAL_MEDIA_BYTES = 50 * 1024 * 1024;

async function downloadMedia(url: string, mime: string): Promise<Buffer> {
  const target = new URL(url);
  if (target.protocol !== "https:" || target.username || target.password)
    throw Error("invalid media URL");
  const r = await fetch(target, {
    redirect: "error",
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok || !r.body || r.headers.get("content-type")?.split(";")[0] !== mime)
    throw Error("media unavailable");
  const length = Number(r.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_SOCIAL_MEDIA_BYTES)
    throw Error("media too large");
  const chunks: Buffer[] = [];
  const reader = r.body.getReader();
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > MAX_SOCIAL_MEDIA_BYTES) {
      await reader.cancel();
      throw Error("media too large");
    }
    chunks.push(Buffer.from(part.value));
  }
  if (!size) throw Error("empty media");
  return Buffer.concat(chunks);
}

async function uploadVkFile(
  uploadUrl: string,
  field: "photo" | "video_file",
  filename: string,
  mime: string,
  bytes: Buffer,
): Promise<Record<string, any>> {
  const target = new URL(uploadUrl);
  if (
    target.protocol !== "https:" ||
    !/(^|\.)vk\.(com|ru)$/.test(target.hostname) ||
    target.username ||
    target.password
  )
    throw Error("invalid VK upload URL");
  const form = new FormData();
  form.append(
    field,
    new Blob([new Uint8Array(bytes)], { type: mime }),
    filename,
  );
  const r = await fetch(target, {
    method: "POST",
    body: form,
    redirect: "error",
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok) throw Error("VK upload failed");
  return (await r.json()) as Record<string, any>;
}

function safeVkId(value: unknown): string {
  const id = String(value ?? "");
  if (!/^-?\d+$/.test(id)) throw Error("invalid VK media id");
  return id;
}
export async function feedback(
  a: Account,
  reply?: { id: string; text: string },
) {
  const { type, secret } = a;
  let rows;
  if (type === "avito" && process.env.AVITO_RATINGS_ENABLED === "true") {
    const j = await call(
      av + (reply ? "answers" : "reviews?offset=0&limit=50"),
      { Authorization: "Bearer " + secret },
      reply ? { reviewId: Number(reply.id), text: reply.text } : undefined,
    );
    if (reply) {
      if (!j.id && !j.answerId) throw Error();
      return [];
    }
    rows = j.reviews;
  } else throw Error();
  if (!Array.isArray(rows)) throw Error();
  return rows
    .filter(
      (x) =>
        x.id && !x.answer && (type !== "avito" || Number.isSafeInteger(x.id)),
    )
    .map((x) => ({
      id: String(x.id),
      text: String(x.text ?? ""),
      rating: Number(x.rating ?? x.productValuation ?? x.score ?? 0),
    }));
}
export async function verifySocial(a: Account) {
  if (!/^\d+$/.test(a.externalRef)) throw Error();
  if (a.type === "vk") {
    const j = await vk("groups.getById", a, {
      group_ids: a.externalRef,
      fields: "can_post",
    });
    const g = j.response.groups[0];
    if (String(g.id) !== a.externalRef || !g.can_post || !g.is_admin)
      throw Error();
  } else if (a.type === "instagram") {
    const j = await call(graph + a.externalRef + "?fields=id,username", {
      Authorization: "Bearer " + a.secret,
    });
    if (j.id !== a.externalRef || !j.username) throw Error();
  } else if (a.type === "threads") {
    const j = await call(threadsApi + "me?fields=id,username", {
      Authorization: "Bearer " + a.secret,
    });
    if (String(j.id) !== a.externalRef || !j.username) throw Error();
  } else if (a.type === "facebook") {
    const j = await call(graph + a.externalRef + "?fields=id,name", {
      Authorization: "Bearer " + a.secret,
    });
    if (j.id !== a.externalRef || !j.name) throw Error();
  } else await feedback(a);
}

/**
 * TikTok stores a *refresh token* as the channel secret (access tokens
 * live 24h). Every publish/verify exchanges it for a fresh access token
 * using the server-side TikTok app credentials, and TikTok rotates the
 * refresh token on each exchange — callers that can persist secrets
 * should save the rotated value returned here.
 */
export interface TikTokTokenExchange {
  accessToken: string;
  refreshToken: string;
  openId: string;
}

export async function refreshTikTokAccessToken(
  refreshToken: string,
): Promise<TikTokTokenExchange> {
  const clientKey = process.env.TIKTOK_CLIENT_KEY ?? "";
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET ?? "";
  if (!clientKey || !clientSecret) throw Error("tiktok app not configured");
  const j = await call(
    tiktokApi + "oauth/token/",
    {},
    {
      client_key: clientKey,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    },
    true,
  );
  const data = (j.data ?? j) as Record<string, any>;
  if (!data.access_token) throw Error("tiktok token exchange failed");
  return {
    accessToken: String(data.access_token),
    refreshToken: String(data.refresh_token ?? refreshToken),
    openId: String(data.open_id ?? ""),
  };
}

export async function verifyTikTok(a: Account) {
  const exchange = await refreshTikTokAccessToken(a.secret);
  const j = await call(
    tiktokApi + "user/info/?fields=open_id,display_name",
    { Authorization: "Bearer " + exchange.accessToken },
    {},
  );
  const user = (j.data?.user ?? {}) as Record<string, any>;
  const openId = String(user.open_id ?? exchange.openId ?? "");
  if (!openId) throw Error();
  if (a.externalRef && a.externalRef !== openId) throw Error();
  return { openId, displayName: String(user.display_name ?? "") };
}
export async function publishSocial(
  a: Account,
  text: string,
  url: string | null,
  kind: string | null,
  hooks?: { onSecretRotated?: (newSecret: string) => Promise<void> },
) {
  const failed = {
    kind: "failed" as const,
    safeError: "Проверьте доступ и формат публикации",
  };
  let sending = false;
  try {
    if (a.type === "threads") {
      if (!text.trim() || Array.from(text).length > 500) return failed;
      const auth = { Authorization: "Bearer " + a.secret };
      const base = threadsApi + a.externalRef;
      const container = await call(
        base + "/threads",
        auth,
        { media_type: "TEXT", text },
        true,
      );
      if (!/^\d+$/.test(String(container.id ?? ""))) return failed;
      sending = true;
      const published = await call(
        base + "/threads_publish",
        auth,
        { creation_id: String(container.id) },
        true,
      );
      if (published.id)
        return { kind: "published" as const, messageId: String(published.id) };
      return {
        kind: "unknown" as const,
        safeError: "Проверьте результат на площадке перед повтором",
      };
    }
    if (a.type === "facebook") {
      const base = graph + a.externalRef;
      if (kind === "image" && url?.startsWith("https://")) {
        sending = true;
        const j = await call(
          base + "/photos",
          {},
          { url, caption: text, access_token: a.secret },
          true,
        );
        const id = j.post_id ?? j.id;
        if (id) return { kind: "published" as const, messageId: String(id) };
      } else if (kind === "video" && url?.startsWith("https://")) {
        sending = true;
        const j = await call(
          base + "/videos",
          {},
          { file_url: url, description: text, access_token: a.secret },
          true,
        );
        if (j.id)
          return { kind: "published" as const, messageId: String(j.id) };
      } else if (!kind) {
        sending = true;
        const j = await call(
          base + "/feed",
          {},
          { message: text, access_token: a.secret },
          true,
        );
        if (j.id)
          return { kind: "published" as const, messageId: String(j.id) };
      }
      return failed;
    }
    if (a.type === "tiktok") {
      if (kind !== "video" || !url?.startsWith("https://")) return failed;
      const exchange = await refreshTikTokAccessToken(a.secret);
      if (exchange.refreshToken && exchange.refreshToken !== a.secret) {
        await hooks
          ?.onSecretRotated?.(exchange.refreshToken)
          .catch(() => undefined);
      }
      const auth = { Authorization: "Bearer " + exchange.accessToken };
      const info = await call(
        tiktokApi + "post/publish/creator_info/query/",
        auth,
        {},
      );
      const creator = (info.data ?? {}) as Record<string, any>;
      const privacyOptions: string[] = Array.isArray(
        creator.privacy_level_options,
      )
        ? creator.privacy_level_options
        : [];
      const privacyLevel = privacyOptions.includes("PUBLIC_TO_EVERYONE")
        ? "PUBLIC_TO_EVERYONE"
        : (privacyOptions[0] ?? "SELF_ONLY");
      sending = true;
      const init = await call(tiktokApi + "post/publish/video/init/", auth, {
        post_info: {
          title: text.slice(0, 2200),
          privacy_level: privacyLevel,
          disable_duet: Boolean(creator.duet_disabled),
          disable_comment: Boolean(creator.comment_disabled),
          disable_stitch: Boolean(creator.stitch_disabled),
        },
        source_info: { source: "PULL_FROM_URL", video_url: url },
      });
      const publishId = String(init.data?.publish_id ?? "");
      if (!publishId) return failed;
      const delayMs = Number(process.env.TIKTOK_POLL_DELAY_MS ?? 5000);
      for (let i = 0; i < 24; i++) {
        if (delayMs > 0)
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        const s = await call(tiktokApi + "post/publish/status/fetch/", auth, {
          publish_id: publishId,
        });
        const status = String(s.data?.status ?? "");
        if (status === "PUBLISH_COMPLETE") {
          return {
            kind: "published" as const,
            messageId: String(s.data?.publicaly_available_post_id ?? publishId),
          };
        }
        if (status === "FAILED") return failed;
      }
      return {
        kind: "unknown" as const,
        safeError: "Проверьте результат на площадке перед повтором",
      };
    }
    if (a.type === "vk") {
      let attachment: string | undefined;
      if (kind === "image" && url?.startsWith("https://")) {
        const bytes = await downloadMedia(url, "image/jpeg");
        const upload = await vk("photos.getWallUploadServer", a, {
          group_id: a.externalRef,
        });
        const uploadUrl = String(upload.response?.upload_url ?? "");
        const uploaded = await uploadVkFile(
          uploadUrl,
          "photo",
          "post.jpg",
          "image/jpeg",
          bytes,
        );
        if (!uploaded.photo || !uploaded.server || !uploaded.hash)
          return failed;
        const saved = await vk("photos.saveWallPhoto", a, {
          group_id: a.externalRef,
          server: String(uploaded.server),
          photo: String(uploaded.photo),
          hash: String(uploaded.hash),
        });
        const photo = saved.response?.[0];
        if (!photo?.owner_id || !photo?.id) return failed;
        attachment = `photo${safeVkId(photo.owner_id)}_${safeVkId(photo.id)}`;
      } else if (kind === "video" && url?.startsWith("https://")) {
        const bytes = await downloadMedia(url, "video/mp4");
        const saved = await vk("video.save", a, {
          group_id: a.externalRef,
          name: text.slice(0, 128) || "Публикация",
          wallpost: "0",
        });
        const uploadUrl = String(saved.response?.upload_url ?? "");
        const ownerId = safeVkId(saved.response?.owner_id);
        const videoId = safeVkId(saved.response?.video_id);
        if (!uploadUrl) return failed;
        await uploadVkFile(
          uploadUrl,
          "video_file",
          "post.mp4",
          "video/mp4",
          bytes,
        );
        attachment = `video${ownerId}_${videoId}`;
      } else if (kind) {
        return failed;
      }

      sending = true;
      const j = await vk("wall.post", a, {
        owner_id: "-" + a.externalRef,
        from_group: "1",
        message: text,
        ...(attachment ? { attachments: attachment } : {}),
      });
      if (j.response?.post_id)
        return {
          kind: "published" as const,
          messageId: String(j.response.post_id),
        };
    } else if (a.type === "instagram" && url?.startsWith("https://")) {
      const auth = { Authorization: "Bearer " + a.secret };
      const base = graph + a.externalRef;
      const c = await call(
        base + "/media",
        auth,
        {
          caption: text,
          ...(kind === "video"
            ? { media_type: "REELS", video_url: url }
            : { image_url: url }),
        },
        true,
      );
      if (!/^\d+$/.test(c.id)) return failed;
      for (let i = 0; i < 22; i++) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        const s = await call(graph + c.id + "?fields=status_code", auth);
        if (s.status_code === "IN_PROGRESS") continue;
        if (s.status_code !== "FINISHED") return failed;
        sending = true;
        const j = await call(
          base + "/media_publish",
          auth,
          { creation_id: c.id },
          true,
        );
        if (j.id)
          return { kind: "published" as const, messageId: String(j.id) };
        break;
      }
    }
  } catch {}
  return sending
    ? {
        kind: "unknown" as const,
        safeError: "Проверьте результат на площадке перед повтором",
      }
    : failed;
}
