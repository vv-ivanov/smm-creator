import { createHmac, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
export const prices = { start: 150, business: 300, premium: 500 };
export async function stripe(
  path: string,
  body?: URLSearchParams,
  key?: string,
) {
  const token = process.env.STRIPE_TEST_KEY;
  if (!token?.startsWith("sk_test_")) throw Error("Stripe unavailable");
  try {
    const r = await fetch("https://api.stripe.com/v1/" + path, {
      headers: {
        Authorization: "Bearer " + token,
        "Stripe-Version": "2025-03-31.basil",
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      signal: AbortSignal.timeout(8000),
      ...(body ? { method: "POST", body } : {}),
    });
    const j = (await r.json()) as Record<string, any>;
    if (!r.ok || j.livemode !== false) throw Error();
    return j;
  } catch {
    throw Error("Stripe unavailable");
  }
}

export function validStripeSignature(
  raw: Buffer,
  header: string,
  key: string,
  now = Date.now(),
) {
  const parts = header.split(",").map((x) => x.trim());
  const timestamp = parts.find((x) => x.startsWith("t="))?.slice(2);
  if (
    !key ||
    !timestamp ||
    !/^\d+$/.test(timestamp) ||
    Math.abs(now / 1000 - Number(timestamp)) > 300
  )
    return false;
  const expected = createHmac("sha256", key)
    .update(timestamp + ".")
    .update(raw)
    .digest();
  return parts.some(
    (x) =>
      /^v1=[a-f0-9]{64}$/.test(x) &&
      timingSafeEqual(expected, Buffer.from(x.slice(3), "hex")),
  );
}
export async function readCheckout(org: string, id: string) {
  const s = await stripe(
    "checkout/sessions/" +
      encodeURIComponent(id) +
      "?expand[]=subscription.latest_invoice",
  );
  if (s.id !== id || s.client_reference_id !== org || s.mode !== "subscription")
    throw Error("Checkout mismatch");
  const sub = s.subscription;
  if (sub && (!sub.id || sub.customer !== s.customer || sub.livemode !== false))
    throw Error("Subscription mismatch");
  const item = sub?.items?.data?.[0];
  const plan = s.metadata?.plan;
  const invoice = sub?.latest_invoice;
  const paid =
    s.status === "complete" &&
    s.payment_status === "paid" &&
    sub?.status === "active" &&
    invoice?.status === "paid" &&
    invoice.customer === s.customer &&
    invoice.livemode === false &&
    invoice.amount_paid > 0 &&
    sub.items.data.length === 1 &&
    !sub.items.has_more &&
    Object.hasOwn(prices, plan) &&
    item.price.currency === "usd" &&
    item.price.unit_amount === prices[plan as keyof typeof prices] * 100 &&
    item.price.recurring.interval === "month" &&
    item.price.recurring.interval_count === 1 &&
    item.quantity === 1 &&
    item.current_period_end > Date.now() / 1000;
  return {
    plan,
    url: s.url,
    status: sub?.status ?? s.status,
    subscription: sub?.id ?? null,
    until: paid ? new Date(item.current_period_end * 1000) : null,
    code: paid ? plan : "start",
  };
}
export async function syncStripeEvent(db: PoolClient, e: Record<string, any>) {
  if (e.livemode !== false || !/^evt_[a-zA-Z0-9_]+$/.test(e.id))
    throw Error("Invalid test event");
  const obj = e.data?.object;
  const checkout = [
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
  ].includes(e.type);
  const invoice = ["invoice.paid", "invoice.payment_failed"].includes(e.type);
  const subscription = [
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "customer.subscription.paused",
    "customer.subscription.resumed",
  ].includes(e.type);
  if (!checkout && !invoice && !subscription) return;
  const ref = invoice
    ? (obj.parent?.subscription_details?.subscription ?? obj.subscription)
    : obj.id;
  if (!ref || typeof ref !== "string") return;
  await db.query("begin");
  try {
    const seen = await db.query(
      "insert into app.stripe_events(event_id) values($1) on conflict do nothing",
      [e.id],
    );
    if (seen.rowCount) {
      const row = (
        await db.query(
          "select organization_id,checkout_id,stripe_subscription_id from app.organization_settings where " +
            (checkout ? "checkout_id" : "stripe_subscription_id") +
            "=$1 for update",
          [ref],
        )
      ).rows[0];
      if (row) {
        const state = await readCheckout(row.organization_id, row.checkout_id);
        if (
          row.stripe_subscription_id &&
          state.subscription !== row.stripe_subscription_id
        )
          throw Error("Subscription changed");
        await db.query(
          "update app.organization_settings set stripe_subscription_id=$2,plan_code=$3,paid_until=$4,updated_at=now() where organization_id=$1",
          [row.organization_id, state.subscription, state.code, state.until],
        );
      }
    }
    await db.query("commit");
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}
