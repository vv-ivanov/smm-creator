import { setResponseHeader } from "h3";
import { getEnv } from "@ai-office/config";

export default defineEventHandler((event) => {
  const base = getEnv().APP_ORIGIN.replace(/\/$/, "");
  setResponseHeader(event, "content-type", "application/xml; charset=utf-8");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/</loc></url></urlset>`;
});
