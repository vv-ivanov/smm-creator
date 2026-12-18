import { z } from "zod";
import { requireTenant } from "../../../utils/tenant";
import {
  matchesPublicTrend,
  parsePublicTrendFeed,
  type PublicTrend,
} from "../../../utils/public-trends";

const inputSchema = z.object({
  region: z.enum(["RU", "KZ", "US", "GB", "DE", "TR"]),
  topic: z.string().trim().max(150).default(""),
});
const cache = new Map<string, { expires: number; items: PublicTrend[] }>();
export default defineEventHandler(async (event) => {
  const org = getRouterParam(event, "orgId")!;
  await requireTenant(event, org);
  const input = inputSchema.parse(getQuery(event));
  let entry = cache.get(input.region);
  if (!entry || entry.expires <= Date.now()) {
    try {
      const url = new URL("https://trends.google.com/trending/rss");
      url.searchParams.set("geo", input.region);
      const response = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/rss+xml, application/xml, text/xml" },
      });
      if (!response.ok || !response.body) throw Error();
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > 1024 * 1024) {
          await reader.cancel();
          throw Error();
        }
        chunks.push(part.value);
      }
      const xml = new TextDecoder().decode(Buffer.concat(chunks));
      const items = parsePublicTrendFeed(xml);
      entry = { expires: Date.now() + 10 * 60 * 1000, items };
      cache.set(input.region, entry);
    } catch {
      throw createError({
        statusCode: 502,
        statusMessage:
          "Не удалось загрузить публичную ленту Google Trends. Попробуйте позже.",
      });
    }
  }
  const matches = entry.items.filter((item) =>
    matchesPublicTrend(item, input.topic),
  );
  return {
    region: input.region,
    topic: input.topic,
    matches,
    other: entry.items.filter((item) => !matches.includes(item)),
    fetchedAt: new Date(entry.expires - 10 * 60 * 1000).toISOString(),
  };
});
