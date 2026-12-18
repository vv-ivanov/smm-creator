export type PublicTrend = {
  title: string;
  traffic: string;
  publishedAt: string;
  articles: Array<{ title: string; url: string; source: string }>;
};
function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(
      /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
      (whole, entity: string) => {
        const named: Record<string, string> = {
          amp: "&",
          lt: "<",
          gt: ">",
          quot: '"',
          apos: "'",
        };
        if (entity[0] !== "#") return named[entity.toLowerCase()] ?? whole;
        const n =
          entity[1]?.toLowerCase() === "x"
            ? parseInt(entity.slice(2), 16)
            : parseInt(entity.slice(1), 10);
        return Number.isInteger(n) &&
          n > 0 &&
          n <= 0x10ffff &&
          !(n >= 0xd800 && n <= 0xdfff)
          ? String.fromCodePoint(n)
          : "";
      },
    );
}
function tag(xml: string, name: string): string {
  const match = xml.match(
    new RegExp(`<${name}\\s*>([\\s\\S]*?)<\\/${name}\\s*>`, "i"),
  );
  return decodeXml(match?.[1] ?? "").trim();
}
export function parsePublicTrendFeed(xml: string): PublicTrend[] {
  if (!/<rss(?:\s|>)/i.test(xml) || /<!DOCTYPE|<!ENTITY/i.test(xml))
    throw new Error("Invalid feed");
  return [...xml.matchAll(/<item\s*>([\s\S]*?)<\/item\s*>/gi)]
    .slice(0, 100)
    .flatMap((match) => {
      const block = match[1] ?? "";
      const title = tag(block, "title").slice(0, 250);
      if (!title) return [];
      const articles = [
        ...block.matchAll(/<ht:news_item\s*>([\s\S]*?)<\/ht:news_item\s*>/gi),
      ]
        .slice(0, 5)
        .flatMap((article) => {
          const item = article[1] ?? "";
          const title = tag(item, "ht:news_item_title").slice(0, 300);
          try {
            const url = new URL(tag(item, "ht:news_item_url"));
            if (
              !title ||
              !["http:", "https:"].includes(url.protocol) ||
              url.username ||
              url.password
            )
              return [];
            return [
              {
                title,
                url: url.href,
                source: tag(item, "ht:news_item_source").slice(0, 120),
              },
            ];
          } catch {
            return [];
          }
        });
      return [
        {
          title,
          traffic: tag(block, "ht:approx_traffic").slice(0, 40),
          publishedAt: tag(block, "pubDate").slice(0, 80),
          articles,
        },
      ];
    });
}
export function matchesPublicTrend(trend: PublicTrend, topic: string): boolean {
  const words = topic.toLocaleLowerCase("ru").match(/[\p{L}\p{N}]+/gu) ?? [];
  const useful = words.filter((word) => word.length >= 4);
  if (!useful.length) return false;
  const tokens =
    `${trend.title} ${trend.articles.map((article) => article.title).join(" ")}`
      .toLocaleLowerCase("ru")
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  return useful.some((word) =>
    tokens.some((token) =>
      word.length >= 5 ? token.startsWith(word.slice(0, 5)) : token === word,
    ),
  );
}
