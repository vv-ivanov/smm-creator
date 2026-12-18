import { z } from "zod";
import { getEnv } from "@ai-office/config";
import { createDatabase } from "@ai-office/db";
import { requireTenant } from "../../../utils/tenant";
import { effectivePlan } from "../../../utils/plan";
import {
  PHOTO_VIDEO_LIMITS,
  photoVideoPayload,
} from "../../../utils/photo-video";

const api = "https://openrouter.ai/api/v1";
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const schema = z.object({
  postId: z.uuid(),
  start: z
    .object({
      id: z.uuid(),
      kind: z.enum(["image", "video"]),
      prompt: z.string().trim().min(3).max(2000).optional(),
    })
    .optional(),
});

function finiteCost(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function isImageSignature(bytes: Buffer, mime: string): boolean {
  if (mime === "image/jpeg")
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png")
    return bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === "image/webp")
    return (
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP"
    );
  return false;
}

function costWithBuffer(actual: unknown, reservation: number): number {
  const cost = finiteCost(actual);
  return cost === undefined ? reservation : Math.max(reservation, cost * 1.055);
}

export default defineEventHandler(async (event) => {
  const org = getRouterParam(event, "orgId")!;
  await requireTenant(event, org, ["owner", "admin"]);
  const { postId, start } = schema.parse(await readBody(event));
  const env = getEnv();
  if (!env.OPENROUTER_API_KEY)
    throw createError({
      statusCode: 503,
      statusMessage: "OpenRouter не настроен",
    });

  const { pool } = createDatabase(env.DATABASE_URL);
  const db = await pool.connect();
  const headers = {
    Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
    "Content-Type": "application/json",
  };
  try {
    await db.query("begin");
    const settings = (
      await db.query(
        'select plan_code as "planCode", paid_until as "paidUntil", demo_business_until as "demoBusinessUntil", checkout_id as "checkoutId", stripe_subscription_id as "stripeSubscriptionId" from app.organization_settings where organization_id=$1 for update',
        [org],
      )
    ).rows[0];
    const post = (
      await db.query(
        "select status,media_url,media_kind,media_prompt from app.posts where organization_id=$1 and id=$2 for update",
        [org, postId],
      )
    ).rows[0];
    if (!post || !settings) throw createError({ statusCode: 404 });
    const last = (
      await db.query(
        "select * from app.ai_runs where organization_id=$1 and input->>'draft'=$2 and input->>'kind' in ('image','video') order by created_at desc limit 1",
        [org, postId],
      )
    ).rows[0];

    if (start) {
      if (
        post.status !== "draft" ||
        ["submitted", "unknown"].includes(last?.status)
      )
        throw createError({
          statusCode: 409,
          statusMessage: "Дождитесь завершения текущей генерации",
        });
      const prompt = start.prompt?.trim() || (post.media_prompt ?? "").trim();
      if (prompt.length < 3)
        throw createError({
          statusCode: 400,
          statusMessage: "Опишите изображение или видео в поле для идеи медиа",
        });

      const model =
        start.kind === "image"
          ? env.OPENROUTER_IMAGE_MODEL
          : env.OPENROUTER_VIDEO_MODEL;
      const reservation =
        start.kind === "image"
          ? env.OPENROUTER_IMAGE_RESERVATION_USD
          : env.OPENROUTER_VIDEO_RESERVATION_USD;
      const plan = effectivePlan(org, settings, env);
      const usage = (
        await db.query(
          "select coalesce(sum(cost_usd),0) as total, count(*) filter (where input->>'kind'='video' and cost_usd > 0) as videos from app.ai_runs where organization_id=$1 and created_at>=date_trunc('month',now(),'UTC')",
          [org],
        )
      ).rows[0];
      if (
        Number(usage.total) + reservation > plan.limitUsd ||
        (start.kind === "video" &&
          Number(usage.videos) >=
            (PHOTO_VIDEO_LIMITS[plan.code] ?? PHOTO_VIDEO_LIMITS.start!))
      )
        throw createError({
          statusCode: 429,
          statusMessage: "Месячный лимит генераций или AI-бюджет исчерпан",
        });

      await db.query(
        "insert into app.ai_runs(id,organization_id,status,model,input,cost_usd) values($1,$2,'unknown',$3,$4,$5)",
        [
          start.id,
          org,
          model,
          { draft: postId, kind: start.kind, feature: "media_generation" },
          reservation,
        ],
      );
      await db.query("commit");

      if (start.kind === "image") {
        let response: Response;
        try {
          response = await fetch(`${api}/images`, {
            method: "POST",
            headers,
            body: JSON.stringify({ model, prompt, output_format: "jpeg" }),
            redirect: "error",
            signal: AbortSignal.timeout(120_000),
          });
        } catch {
          throw createError({
            statusCode: 502,
            statusMessage:
              "Ответ сервиса не подтверждён; проверьте статус перед повтором",
          });
        }
        if (!response.ok) {
          if (response.status >= 400 && response.status < 500)
            await db.query(
              "update app.ai_runs set status='failed',cost_usd=0,completed_at=now() where id=$1 and organization_id=$2 and status='unknown'",
              [start.id, org],
            );
          throw createError({
            statusCode: 502,
            statusMessage: "Не удалось создать изображение",
          });
        }

        const result = (await response.json()) as {
          data?: Array<{ b64_json?: unknown; media_type?: unknown }>;
          usage?: { cost?: unknown };
        };
        const image = result.data?.[0];
        const b64 = image?.b64_json;
        const mime =
          typeof image?.media_type === "string" ? image.media_type : "";
        if (
          typeof b64 !== "string" ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(b64) ||
          !["image/jpeg", "image/png", "image/webp"].includes(mime) ||
          b64.length > Math.ceil((MAX_MEDIA_BYTES * 4) / 3)
        )
          throw createError({
            statusCode: 502,
            statusMessage:
              "Сервис вернул изображение в неподдерживаемом формате",
          });
        const bytes = Buffer.from(b64, "base64");
        if (
          bytes.length === 0 ||
          bytes.length > MAX_MEDIA_BYTES ||
          !isImageSignature(bytes, mime)
        )
          throw createError({
            statusCode: 502,
            statusMessage: "Не удалось проверить файл изображения",
          });

        const url = `/api/orgs/${encodeURIComponent(org)}/media/${start.id}`;
        const actual = finiteCost(result.usage?.cost);
        const cost = costWithBuffer(actual, reservation);
        await db.query("begin");
        const updated = await db.query(
          "update app.ai_runs set status='completed',completed_at=now(),cost_usd=$3,output=$4 where organization_id=$1 and id=$2 and status='unknown'",
          [org, start.id, cost, { url, actualCostUsd: actual ?? null }],
        );
        if (updated.rowCount) {
          await db.query(
            "insert into app.generated_files values($1,$2,$3,$4)",
            [org, start.id, mime, bytes],
          );
          await db.query(
            "update app.posts set media_url=$3,media_kind='image',version=version+1,updated_at=now() where organization_id=$1 and id=$2 and status='draft'",
            [org, postId, url],
          );
        }
        await db.query("commit");
        return { status: "completed", url, kind: "image", cost };
      }

      let response: Response;
      try {
        response = await fetch(`${api}/videos`, {
          method: "POST",
          headers,
          body: JSON.stringify(photoVideoPayload(prompt, undefined, model)),
          redirect: "error",
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        throw createError({
          statusCode: 502,
          statusMessage:
            "Ответ сервиса не подтверждён; проверьте статус перед повтором",
        });
      }
      if (!response.ok) {
        if (response.status >= 400 && response.status < 500)
          await db.query(
            "update app.ai_runs set status='failed',cost_usd=0,completed_at=now() where id=$1 and organization_id=$2 and status='unknown'",
            [start.id, org],
          );
        throw createError({
          statusCode: 502,
          statusMessage: "Не удалось запустить генерацию видео",
        });
      }
      const result = (await response.json()) as { id?: unknown };
      if (typeof result.id !== "string" || !/^[\w-]{1,200}$/.test(result.id))
        throw createError({
          statusCode: 502,
          statusMessage: "Ответ сервиса не подтверждён",
        });
      await db.query(
        "update app.ai_runs set status='submitted',output=$3 where id=$1 and organization_id=$2 and status='unknown'",
        [start.id, org, { providerJobId: result.id }],
      );
      return { status: "submitted", cost: reservation };
    }

    await db.query("commit");
    if (
      !last ||
      !["media_generation", "photo_video"].includes(last.input?.feature)
    )
      return {
        status: post.media_url ? "completed" : "idle",
        url: post.media_url,
        kind: post.media_kind,
      };
    const reservation =
      last.input?.kind === "image"
        ? env.OPENROUTER_IMAGE_RESERVATION_USD
        : env.OPENROUTER_VIDEO_RESERVATION_USD;
    if (last.status !== "submitted")
      return {
        status: last.status,
        url:
          last.status === "completed"
            ? `/api/orgs/${encodeURIComponent(org)}/media/${last.id}`
            : undefined,
        kind: last.status === "completed" ? last.input?.kind : undefined,
        cost: last.cost_usd,
      };

    const jobId = last.output?.providerJobId;
    if (typeof jobId !== "string" || !/^[\w-]{1,200}$/.test(jobId))
      throw createError({ statusCode: 502 });
    const stateResponse = await fetch(
      `${api}/videos/${encodeURIComponent(jobId)}`,
      {
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!stateResponse.ok) throw createError({ statusCode: 502 });
    const state = (await stateResponse.json()) as {
      status?: string;
      usage?: { cost?: unknown };
    };
    if (["failed", "cancelled", "expired"].includes(state.status ?? "")) {
      await db.query(
        "update app.ai_runs set status='failed',completed_at=now() where organization_id=$1 and id=$2 and status='submitted'",
        [org, last.id],
      );
      return { status: "failed" };
    }
    if (state.status !== "completed")
      return { status: "submitted", cost: last.cost_usd };

    const file = await fetch(
      `${api}/videos/${encodeURIComponent(jobId)}/content?index=0`,
      { headers, redirect: "error", signal: AbortSignal.timeout(120_000) },
    );
    if (
      !file.ok ||
      !file.body ||
      !file.headers.get("content-type")?.startsWith("video/mp4")
    )
      throw createError({ statusCode: 502 });
    const reader = file.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > MAX_MEDIA_BYTES) {
        await reader.cancel();
        throw createError({ statusCode: 413 });
      }
      chunks.push(Buffer.from(part.value));
    }
    if (!size) throw createError({ statusCode: 502 });
    const url = `/api/orgs/${encodeURIComponent(org)}/media/${last.id}`;
    const actual = finiteCost(state.usage?.cost);
    const cost = costWithBuffer(actual, reservation);
    await db.query("begin");
    const updated = await db.query(
      "update app.ai_runs set status='completed',completed_at=now(),cost_usd=$3,output=output || $4::jsonb where organization_id=$1 and id=$2 and status='submitted'",
      [
        org,
        last.id,
        cost,
        JSON.stringify({ url, actualCostUsd: actual ?? null }),
      ],
    );
    if (updated.rowCount) {
      await db.query("insert into app.generated_files values($1,$2,$3,$4)", [
        org,
        last.id,
        "video/mp4",
        Buffer.concat(chunks),
      ]);
      await db.query(
        "update app.posts set media_url=$3,media_kind='video',version=version+1,updated_at=now() where organization_id=$1 and id=$2 and status='draft'",
        [org, postId, url],
      );
    }
    await db.query("commit");
    return { status: "completed", url, kind: "video", cost };
  } finally {
    await db.query("rollback").catch(() => {});
    db.release();
    await pool.end();
  }
});
