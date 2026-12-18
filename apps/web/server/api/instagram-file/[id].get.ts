import { verifyLink } from "@ai-office/core";
import { createDatabase } from "@ai-office/db";
import { getEnv } from "@ai-office/config";
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id")!;
  const { expires, sig } = getQuery(event);
  if (
    typeof expires !== "string" ||
    typeof sig !== "string" ||
    !verifyLink(id, expires, sig, process.env.INSTAGRAM_MEDIA_KEY ?? "")
  )
    throw createError({ statusCode: 403 });
  const { pool } = createDatabase(getEnv().DATABASE_URL);
  try {
    const f = (
      await pool.query(
        "select mime,content from app.generated_files where run_id=$1 and mime in ('image/jpeg','video/mp4')",
        [id],
      )
    ).rows[0];
    if (!f) throw createError({ statusCode: 404 });
    setResponseHeaders(event, {
      "Content-Type": f.mime,
      "Cache-Control": "private, no-store",
      "Content-Length": String(f.content.length),
    });
    return f.content;
  } finally {
    await pool.end();
  }
});
