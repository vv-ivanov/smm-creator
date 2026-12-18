import { expect, it, vi } from "vitest";
import { parseRelatedQueries } from "./search-trends";
it("preserves Google Trends relative values and breakout labels", () => {
  expect(
    parseRelatedQueries({
      related_queries: {
        top: [
          { query: "деревянный стол", value: "100" },
          { query: "стол на заказ", value: 30 },
        ],
        rising: [
          { query: "стол из дуба", value: "Breakout" },
          { query: "круглый стол", value: "+250%" },
          { query: "invalid", value: null },
        ],
      },
    }),
  ).toEqual({
    top: [
      { query: "деревянный стол", value: "100" },
      { query: "стол на заказ", value: "30" },
    ],
    rising: [
      { query: "стол из дуба", value: "Breakout" },
      { query: "круглый стол", value: "+250%" },
    ],
  });
});
it("returns empty lists when Google has insufficient data", () => {
  expect(parseRelatedQueries({})).toEqual({ top: [], rising: [] });
});

it("reads Google Trends widget data without a key", async () => {
  const { fetchGoogleRelatedQueries } = await import("./search-trends");
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      new Response(
        ")]}'\n" +
          JSON.stringify({
            widgets: [
              {
                id: "RELATED_QUERIES_0",
                request: { restriction: {} },
                token: "token",
              },
            ],
          }),
        { headers: { "set-cookie": "NID=test; Path=/" } },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        ")]}'\n" +
          JSON.stringify({
            default: {
              rankedList: [
                { rankedKeyword: [{ query: "стол", value: 100 }] },
                {
                  rankedKeyword: [
                    { query: "стол дуб", value: 250 },
                    { query: "стол ясень", value: 5000 },
                  ],
                },
              ],
            },
          }),
      ),
    );
  expect(
    await fetchGoogleRelatedQueries(
      { topic: "стол", region: "RU", period: "today 3-m" },
      fetcher,
    ),
  ).toEqual({
    top: [{ query: "стол", value: "100" }],
    rising: [
      { query: "стол дуб", value: "+250%" },
      { query: "стол ясень", value: "Breakout" },
    ],
  });
  expect(String(fetcher.mock.calls[1]?.[0])).toContain("/relatedsearches?");
  expect(
    (fetcher.mock.calls[1]?.[1]?.headers as Record<string, string>).cookie,
  ).toBe("NID=test");
});
it("reports Google rate limits without fabricating data", async () => {
  const { fetchGoogleRelatedQueries, GoogleTrendsUnavailable } =
    await import("./search-trends");
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response("", { status: 429 }));
  await expect(
    fetchGoogleRelatedQueries(
      { topic: "coffee", region: "US", period: "today 3-m" },
      fetcher,
    ),
  ).rejects.toMatchObject({ limited: true });
  expect(GoogleTrendsUnavailable).toBeDefined();
  expect(fetcher).toHaveBeenCalledTimes(1);
});
