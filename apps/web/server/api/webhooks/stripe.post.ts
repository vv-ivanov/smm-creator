import { getEnv } from "@ai-office/config";
import { createDatabase } from "@ai-office/db";
import { validStripeSignature, syncStripeEvent } from "../../utils/stripe";
export default defineEventHandler(async (event) => {
  const key = process.env.STRIPE_WEBHOOK_SECRET;
  if (
    process.env.NODE_ENV === "production" ||
    !key?.startsWith("whsec_") ||
    !process.env.STRIPE_TEST_KEY?.startsWith("sk_test_")
  )
    throw createError({ statusCode: 503 });
  const bytes = await readRawBody(event, false);
  const raw = bytes ? Buffer.from(bytes) : null;
  if (
    !raw ||
    !validStripeSignature(raw, getHeader(event, "stripe-signature") ?? "", key)
  )
    throw createError({ statusCode: 400 });
  let payload;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    throw createError({ statusCode: 400 });
  }
  if (payload?.livemode !== false) throw createError({ statusCode: 400 });
  const { pool } = createDatabase(getEnv().DATABASE_URL);
  const db = await pool.connect();
  try {
    await syncStripeEvent(db, payload);
    return { received: true };
  } catch {
    throw createError({ statusCode: 503 });
  } finally {
    db.release();
    await pool.end();
  }
});
