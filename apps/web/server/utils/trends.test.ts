import { expect, it } from "vitest";
import { trendSources } from "./trends";

it("returns unique web citations and discards unsafe or invalid links", () => {
  expect(
    trendSources([
      {
        type: "url_citation",
        url_citation: { title: "News", url: "https://example.com/news" },
      },
      {
        type: "url_citation",
        url_citation: { title: "Duplicate", url: "https://example.com/news" },
      },
      {
        type: "url_citation",
        url_citation: { title: "Bad", url: "javascript:alert(1)" },
      },
      {
        type: "url_citation",
        url_citation: {
          title: "Credentials",
          url: "https://user:pass@example.com/",
        },
      },
    ]),
  ).toEqual([{ title: "News", url: "https://example.com/news" }]);
});
