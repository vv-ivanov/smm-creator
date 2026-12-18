export function trendSources(
  value: unknown,
): Array<{ title: string; url: string }> {
  if (!Array.isArray(value)) return [];
  const found: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();
  for (const item of value) {
    const citation = item?.url_citation;
    if (item?.type !== "url_citation" || typeof citation?.url !== "string")
      continue;
    try {
      const url = new URL(citation.url);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        seen.has(url.href)
      )
        continue;
      seen.add(url.href);
      found.push({
        title:
          typeof citation.title === "string"
            ? citation.title.slice(0, 200)
            : url.hostname,
        url: url.href,
      });
    } catch {
      /* skip malformed source */
    }
  }
  return found.slice(0, 10);
}
