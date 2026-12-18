import { expect, it } from "vitest";
import { matchesPublicTrend, parsePublicTrendFeed } from "./public-trends";
it("parses public RSS results and only exposes safe article links", () => {
  const xml = `<rss><channel><item><title>Мебель &amp; дизайн</title><ht:approx_traffic>2K+</ht:approx_traffic><pubDate>Fri, 18 Dec 2026 10:00:00 GMT</pubDate><ht:news_item><ht:news_item_title><![CDATA[Новая мебельная коллекция]]></ht:news_item_title><ht:news_item_url>https://example.org/news?a=1&amp;b=2</ht:news_item_url><ht:news_item_source>Источник</ht:news_item_source></ht:news_item><ht:news_item><ht:news_item_title>unsafe</ht:news_item_title><ht:news_item_url>javascript:alert(1)</ht:news_item_url></ht:news_item></item></channel></rss>`;
  const [trend] = parsePublicTrendFeed(xml);
  expect(trend).toMatchObject({
    title: "Мебель & дизайн",
    traffic: "2K+",
    articles: [
      {
        title: "Новая мебельная коллекция",
        url: "https://example.org/news?a=1&b=2",
        source: "Источник",
      },
    ],
  });
  expect(matchesPublicTrend(trend!, "мебель на заказ")).toBe(true);
  expect(matchesPublicTrend(trend!, "автомобили")).toBe(false);
});
it("rejects entity declarations and avoids matching short words", () => {
  expect(() =>
    parsePublicTrendFeed('<!DOCTYPE rss [<!ENTITY x "bad">]><rss/>'),
  ).toThrow();
  expect(
    matchesPublicTrend(
      { title: "доставка", traffic: "", publishedAt: "", articles: [] },
      "на и в",
    ),
  ).toBe(false);
});
