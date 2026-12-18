export type SearchTrend = { query: string; value: string };
export function parseRelatedQueries(input: unknown): {
  top: SearchTrend[];
  rising: SearchTrend[];
} {
  const data =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  const raw =
    data.related_queries && typeof data.related_queries === "object"
      ? (data.related_queries as Record<string, unknown>)
      : {};
  function entries(value: unknown): SearchTrend[] {
    if (!Array.isArray(value)) return [];
    return value
      .flatMap((entry: unknown) => {
        if (!entry || typeof entry !== "object") return [];
        const row = entry as Record<string, unknown>;
        if (typeof row.query !== "string" || !row.query.trim()) return [];
        if (typeof row.value !== "string" && typeof row.value !== "number")
          return [];
        return [
          {
            query: row.query.trim().slice(0, 250),
            value: String(row.value).slice(0, 40),
          },
        ];
      })
      .slice(0, 25);
  }
  return { top: entries(raw.top), rising: entries(raw.rising) };
}

export class GoogleTrendsUnavailable extends Error {
  constructor(public readonly limited: boolean) {
    super("Google Trends unavailable");
  }
}

type GoogleTrendsInput = { topic: string; region: string; period: string };
export async function fetchGoogleRelatedQueries(
  input: GoogleTrendsInput,
  fetcher: typeof fetch = fetch,
): Promise<{ top: SearchTrend[]; rising: SearchTrend[] }> {
  const headers = {
    "User-Agent": "Mozilla/5.0 (compatible; TrendReader/1.0)",
    "Accept-Language": "en-US,en;q=0.9",
  };
  async function get(
    url: URL,
    cookie?: string,
  ): Promise<{ data: Record<string, any>; cookie: string }> {
    const response = await fetcher(url, {
      headers: { ...headers, ...(cookie ? { cookie } : {}) },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok)
      throw new GoogleTrendsUnavailable(response.status === 429);
    const text = await response.text();
    const json = text.replace(/^\)\]\}',?\s*/, "");
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      throw new GoogleTrendsUnavailable(false);
    }
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new GoogleTrendsUnavailable(false);
    const cookieHeader = response.headers
      .getSetCookie()
      .map((x) => x.split(";")[0])
      .filter(Boolean)
      .join("; ");
    return { data: data as Record<string, any>, cookie: cookieHeader };
  }
  const explore = new URL("https://trends.google.com/trends/api/explore");
  explore.searchParams.set("hl", "en-US");
  explore.searchParams.set("tz", "0");
  explore.searchParams.set(
    "req",
    JSON.stringify({
      comparisonItem: [
        {
          keyword: input.topic,
          geo: input.region === "world" ? "" : input.region,
          time: input.period,
        },
      ],
      category: 0,
      property: "",
    }),
  );
  const first = await get(explore);
  const widgets = first.data.widgets;
  if (!Array.isArray(widgets)) throw new GoogleTrendsUnavailable(false);
  const widget = widgets.find(
    (x: any) => typeof x?.id === "string" && x.id.startsWith("RELATED_QUERIES"),
  );
  if (!widget) return { top: [], rising: [] };
  if (!widget.request || typeof widget.token !== "string")
    throw new GoogleTrendsUnavailable(false);
  const related = new URL(
    "https://trends.google.com/trends/api/widgetdata/relatedsearches",
  );
  related.searchParams.set("hl", "en-US");
  related.searchParams.set("tz", "0");
  related.searchParams.set("req", JSON.stringify(widget.request));
  related.searchParams.set("token", widget.token);
  const result = await get(related, first.cookie);
  const ranked = result.data.default?.rankedList;
  if (!Array.isArray(ranked)) throw new GoogleTrendsUnavailable(false);
  function entries(index: number, rising: boolean): SearchTrend[] {
    const rows = ranked[index]?.rankedKeyword;
    if (!Array.isArray(rows)) return [];
    return rows
      .flatMap((row: any) => {
        if (
          typeof row?.query !== "string" ||
          !row.query.trim() ||
          typeof row.value !== "number"
        )
          return [];
        const value = rising
          ? row.value >= 5000
            ? "Breakout"
            : `+${row.value}%`
          : String(row.value);
        return [{ query: row.query.trim().slice(0, 250), value }];
      })
      .slice(0, 25);
  }
  return { top: entries(0, false), rising: entries(1, true) };
}
