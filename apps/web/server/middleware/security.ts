import { createError, getHeader, setResponseHeaders } from "h3";
import { getEnv } from "@ai-office/config";

export default defineEventHandler((event) => {
  setResponseHeaders(event, {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  });

  if (event.path.startsWith("/api") || event.path.startsWith("/app")) {
    setResponseHeaders(event, { "Cache-Control": "private, no-store" });
  }

  if (!["POST", "PUT", "PATCH", "DELETE"].includes(event.method)) return;
  if (event.path.startsWith("/api/auth") || event.path.startsWith("/api/webhooks")) return;
  const cookie = getHeader(event, "cookie");
  if (!cookie) return;
  const origin = getHeader(event, "origin");
  const expected = getEnv().APP_ORIGIN;
  const fetchSite = getHeader(event, "sec-fetch-site");
  if (!origin || origin !== expected || fetchSite === "cross-site") {
    throw createError({ statusCode: 403, statusMessage: "Invalid request origin", data: { code: "CSRF_REJECTED" } });
  }
});
