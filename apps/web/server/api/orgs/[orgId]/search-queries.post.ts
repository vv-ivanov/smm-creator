import { z } from "zod";
import {
  and,
  aiRuns,
  createDatabase,
  eq,
  gte,
  organizationSettings,
  sql,
} from "@ai-office/db";
import { desc } from "drizzle-orm";
import { getEnv } from "@ai-office/config";
import { requireTenant } from "../../../utils/tenant";
import {
  fetchGoogleRelatedQueries,
  GoogleTrendsUnavailable,
  parseRelatedQueries,
} from "../../../utils/search-trends";

const schema = z.object({
  id: z.uuid(),
  topic: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .refine((v) => !v.includes(","), "Укажите одну тему"),
  region: z.enum(["world", "RU", "KZ", "US", "GB", "DE", "TR"]),
  period: z.enum(["today 1-m", "today 3-m", "today 12-m"]),
});
const MAX_MONTHLY_SEARCHES = 30;
export default defineEventHandler(async (event) => {
  const org = getRouterParam(event, "orgId")!;
  await requireTenant(event, org);
  const input = schema.parse(await readBody(event));
  const key = process.env.SERPAPI_API_KEY?.trim();
  const { db, pool } = createDatabase(getEnv().DATABASE_URL);
  try {
    const reserved = await db.transaction(async (tx) => {
      const [settings] = await tx
        .select({ organizationId: organizationSettings.organizationId })
        .from(organizationSettings)
        .where(eq(organizationSettings.organizationId, org))
        .for("update");
      if (!settings) return { kind: "missing" as const };
      const [existing] = await tx
        .select({ id: aiRuns.id })
        .from(aiRuns)
        .where(eq(aiRuns.id, input.id));
      if (existing) return { kind: "duplicate" as const };
      const since = new Date(Date.now() - 6 * 60 * 60 * 1000);
      const [cached] = await tx
        .select({
          id: aiRuns.id,
          input: aiRuns.input,
          output: aiRuns.output,
          createdAt: aiRuns.createdAt,
        })
        .from(aiRuns)
        .where(
          and(
            eq(aiRuns.organizationId, org),
            eq(aiRuns.promptVersion, "search-queries-v1"),
            eq(aiRuns.status, "completed"),
            gte(aiRuns.createdAt, since),
            sql`${aiRuns.input}->>'topic' = ${input.topic}`,
            sql`${aiRuns.input}->>'region' = ${input.region}`,
            sql`${aiRuns.input}->>'period' = ${input.period}`,
          ),
        )
        .orderBy(desc(aiRuns.createdAt))
        .limit(1);
      if (cached) return { kind: "cached" as const, row: cached };
      const month = new Date(
        Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1),
      );
      const [usage] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(aiRuns)
        .where(
          and(
            eq(aiRuns.organizationId, org),
            eq(aiRuns.promptVersion, "search-queries-v1"),
            gte(aiRuns.createdAt, month),
          ),
        );
      if ((usage?.total ?? 0) >= MAX_MONTHLY_SEARCHES)
        return { kind: "limit" as const };
      await tx.insert(aiRuns).values({
        id: input.id,
        organizationId: org,
        status: "running",
        model: key ? "google-trends/serpapi" : "google-trends/direct",
        promptVersion: "search-queries-v1",
        input: {
          topic: input.topic,
          region: input.region,
          period: input.period,
        },
        costUsd: "0",
        inputTokens: 0,
        outputTokens: 0,
      });
      return { kind: "new" as const };
    });
    if (reserved.kind === "cached")
      return {
        id: reserved.row.id,
        ...(reserved.row.input as object),
        ...(reserved.row.output as object),
        createdAt: reserved.row.createdAt,
        cached: true,
      };
    if (reserved.kind !== "new")
      throw createError({
        statusCode: reserved.kind === "limit" ? 429 : 409,
        statusMessage:
          reserved.kind === "limit"
            ? "Достигнут лимит 30 поисков запросов в месяц"
            : "Поиск уже запущен или организация не настроена",
      });
    let related: ReturnType<typeof parseRelatedQueries>;
    try {
      if (!key) {
        related = await fetchGoogleRelatedQueries(input);
      } else {
        const params = new URLSearchParams({
          engine: "google_trends",
          data_type: "RELATED_QUERIES",
          q: input.topic,
          date: input.period,
          hl: "en",
          api_key: key,
        });
        if (input.region !== "world") params.set("geo", input.region);
        const response = await fetch(
          `https://serpapi.com/search.json?${params}`,
          { redirect: "error", signal: AbortSignal.timeout(60000) },
        );
        if (!response.ok) throw Error("provider error");
        const payload = (await response.json()) as Record<string, unknown>;
        if (payload.error) throw Error("provider error");
        related = parseRelatedQueries(payload);
      }
    } catch (error) {
      await db
        .update(aiRuns)
        .set({
          status: "failed",
          error: "search_provider_error",
          completedAt: new Date(),
        })
        .where(and(eq(aiRuns.id, input.id), eq(aiRuns.organizationId, org)));
      throw createError({
        statusCode: 502,
        statusMessage:
          error instanceof GoogleTrendsUnavailable && error.limited
            ? "Google Trends временно ограничил автоматические запросы. Попробуйте позже или откройте Google Trends по ссылке."
            : "Не удалось получить данные Google Trends. Попробуйте позже или откройте Google Trends по ссылке.",
      });
    }
    const output = {
      ...related,
      source: key ? "serpapi" : "google",
      searchedAt: new Date().toISOString(),
    };
    await db
      .update(aiRuns)
      .set({ status: "completed", output, completedAt: new Date() })
      .where(and(eq(aiRuns.id, input.id), eq(aiRuns.organizationId, org)));
    return {
      id: input.id,
      topic: input.topic,
      region: input.region,
      period: input.period,
      ...output,
      cached: false,
    };
  } finally {
    await pool.end();
  }
});
