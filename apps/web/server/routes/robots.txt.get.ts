import { setResponseHeader } from "h3";
import { getEnv } from "@ai-office/config";

export default defineEventHandler((event) => {
  const base = getEnv().APP_ORIGIN.replace(/\/$/, "");
  setResponseHeader(event, "content-type", "text/plain; charset=utf-8");
  return `User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /api\n\nSitemap: ${base}/sitemap.xml\n`;
});
