import {effectivePlan} from "../../../utils/plan";
import { z } from "zod";
import { getEnv } from "@ai-office/config";
import { createDatabase } from "@ai-office/db";
import { requireTenant } from "../../../utils/tenant";
import { prices, stripe, readCheckout } from "../../../utils/stripe";
export default defineEventHandler(async (event) => {
  const org = getRouterParam(event, "orgId")!;
  await requireTenant(event, org, ["owner"]);
  const { plan } = z
    .object({ plan: z.enum(["start", "business", "premium"]).optional() })
    .parse(await readBody(event));
  const env = getEnv();
  const { pool } = createDatabase(env.DATABASE_URL);
  const db = await pool.connect();
  try {
    await db.query("begin");
    const row = (
      await db.query(
        "select checkout_id, plan_code as \"planCode\", paid_until as \"paidUntil\", demo_business_until as \"demoBusinessUntil\", checkout_id as \"checkoutId\", stripe_subscription_id as \"stripeSubscriptionId\" from app.organization_settings where organization_id=$1 for update",
        [org],
      )
    ).rows[0];
    if (!row) throw createError({ statusCode: 409 });
    const currentPlan=effectivePlan(org,row,env)
    if(currentPlan.demo){
      if(plan)throw createError({statusCode:409})
      const usage=await db.query("select coalesce(sum(cost_usd),0) as total from app.ai_runs where organization_id=$1 and created_at>=date_trunc('month',now(),'UTC')",[org])
      return {...currentPlan,status:"active",priceUsd:prices.business,usedUsd:Number(usage.rows[0].total)}
    }
  if (
    process.env.NODE_ENV === "production" ||
    !process.env.STRIPE_TEST_KEY?.startsWith("sk_test_")
  )
    throw createError({ statusCode: 503 });
    const old = row.checkout_id;
    let status = "inactive",
      until = null,
      code = "start";
    let subscription = null;
    if (old) {
      const current = await readCheckout(org, old);
      if (current.status === "open" && plan) {
        if (current.plan !== plan) throw createError({ statusCode: 409 });
        return { url: current.url };
      }
      ({ status, until, code, subscription } = current);
    }
    let url = null,
      id = old;
    if (
      plan &&
      ["inactive", "expired", "canceled", "incomplete_expired"].includes(status)
    ) {
      const back = new URL("/app/settings", env.BETTER_AUTH_URL).href;
      const s = await stripe(
        "checkout/sessions",
        new URLSearchParams({
          mode: "subscription",
          client_reference_id: org,
          "metadata[plan]": plan,
          success_url: back,
          cancel_url: back,
          "line_items[0][price_data][currency]": "usd",
          "line_items[0][price_data][unit_amount]": String(prices[plan] * 100),
          "line_items[0][price_data][recurring][interval]": "month",
          "line_items[0][price_data][product_data][name]": "AI Office " + plan,
          "line_items[0][quantity]": "1",
        }),
        "office-" + org + "-" + (old || "first"),
      );
      subscription = null;
      id = s.id;
      url = s.url;
      status = "open";
    }
    await db.query(
      "update app.organization_settings set checkout_id=$2,paid_until=$3,plan_code=$4,stripe_subscription_id=$5 where organization_id=$1",
      [org, id, until, code, subscription],
    );
    await db.query("commit");
    return { status, until, code, url };
  } finally {
    await db.query("rollback").catch(() => {});
    db.release();
    await pool.end();
  }
});
