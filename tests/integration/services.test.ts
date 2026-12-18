import { createServer } from "node:http";
import { createRequire } from "node:module";
import { beforeAll, afterAll, afterEach, it, expect, vi } from "vitest";
import { createHmac, randomUUID } from "node:crypto";
import {
  createDatabase,
  runDrizzleMigrations,
} from "../../packages/db/src/index";
import { createPgBoss } from "../../packages/jobs/src/index";
import {
  encryptSecret,
  EncryptionKeyRing,
  verifyLink,
  mediaLink,
} from "../../packages/core/src/index";
import { createPostPublisher } from "../../apps/worker/src/post-publisher";
import {
  syncStripeEvent,
  validStripeSignature,
} from "../../apps/web/server/utils/stripe";
const port = process.env.OFFICE_TEST_PORT;
if (!port || !/^\d+$/.test(port) || !process.env.POSTGRES_PASSWORD)
  throw Error("Use sh scripts/test-services.sh");
const url =
  "postgresql://postgres:" +
  encodeURIComponent(process.env.POSTGRES_PASSWORD) +
  "@127.0.0.1:" +
  port +
  "/office_isolated";
const { pool, db } = createDatabase(url);
beforeAll(async () => {
  await runDrizzleMigrations(url);
  await pool.query(
    "insert into auth.organization(id,name,slug) values ('a','A','a'),('b','B','b'); insert into app.organization_settings(organization_id,checkout_id) values ('a','cs_demo'),('b','cs_other')",
  );
});
afterAll(async () => {
  await pool.end();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("checks exact bytes, multiple signatures, timestamp and tampering", () => {
  const raw = Buffer.from('{"a": 1}'),
    t = 1700000000;
  const sig = createHmac("sha256", "test")
    .update(t + ".")
    .update(raw)
    .digest("hex");
  const header = "t=" + t + ",v1=old,v1=" + sig;
  expect(validStripeSignature(raw, header, "test", t * 1000)).toBe(true);
  expect(
    validStripeSignature(Buffer.from('{"a":1}'), header, "test", t * 1000),
  ).toBe(false);
  expect(validStripeSignature(raw, header, "test", t * 1000 + 301000)).toBe(
    false,
  );
  expect(validStripeSignature(raw, header, "wrong", t * 1000)).toBe(false);
});
it("binds the checkout, rolls back mismatches, deduplicates, renews and revokes", async () => {
  vi.stubEnv("STRIPE_TEST_KEY", "sk_test_fixture");
  const now = Math.floor(Date.now() / 1000);
  const item = {
    current_period_end: now + 1000,
    quantity: 1,
    price: {
      currency: "usd",
      unit_amount: 30000,
      recurring: { interval: "month", interval_count: 1 },
    },
  };
  const sub = {
    id: "sub_demo",
    customer: "cus",
    status: "active",
    livemode: false,
    items: { data: [item] },
    latest_invoice: {
      customer: "cus",
      status: "paid",
      livemode: false,
      amount_paid: 30000,
    },
  };
  const session = {
    id: "cs_demo",
    mode: "subscription",
    client_reference_id: "b",
    metadata: { plan: "business" },
    customer: "cus",
    status: "complete",
    payment_status: "paid",
    livemode: false,
    subscription: sub,
  };
  const mock = vi.fn(async () => Response.json(session));
  vi.stubGlobal("fetch", mock);
  const client = await pool.connect();
  const apply = (id: string, type: string, obj: object) =>
    syncStripeEvent(client, {
      id: "evt_" + id,
      type,
      livemode: false,
      data: { object: obj },
    });
  const read = async () =>
    (
      await client.query(
        "select plan_code,paid_until from app.organization_settings order by organization_id",
      )
    ).rows;
  try {
    const activate = () =>
      apply("one", "checkout.session.completed", { id: "cs_demo" });
    await expect(activate()).rejects.toThrow();
    session.client_reference_id = "a";
    await activate();
    await activate();
    expect(mock).toHaveBeenCalledTimes(2);
    expect((await read()).map((x) => x.plan_code)).toEqual([
      "business",
      "start",
    ]);
    item.current_period_end += 2000;
    await apply("two", "invoice.paid", {
      parent: { subscription_details: { subscription: "sub_demo" } },
    });
    expect((await read())[0].paid_until.getTime()).toBe(
      item.current_period_end * 1000,
    );
    sub.latest_invoice.status = "open";
    await apply("three", "invoice.payment_failed", {
      subscription: "sub_demo",
    });
    expect((await read())[0].paid_until).toBeNull();
    sub.latest_invoice.status = "paid";
    sub.status = "canceled";
    await apply("four", "customer.subscription.deleted", { id: "sub_demo" });
    await apply("late", "customer.subscription.updated", { id: "sub_demo" });
    expect((await read())[0].plan_code).toBe("start");
  } finally {
    client.release();
  }
});
it("binds media links to one file and one hour", () => {
  const key = "x".repeat(32),
    id = randomUUID(),
    now = Date.now();
  const u = new URL(mediaLink(id, "https://media.example.org", key, now));
  const check = (i: string, t: number) =>
    verifyLink(
      i,
      u.searchParams.get("expires")!,
      u.searchParams.get("sig")!,
      key,
      t,
    );
  expect(check(id, now)).toBe(true);
  expect(check(id, now + 3600000)).toBe(false);
  expect(check(randomUUID(), now)).toBe(false);
});
it("dispatches only due jobs through isolated pg-boss and never resends unknown results", async () => {
  const jobs = createPgBoss({ connectionString: url });
  const key = "ab".repeat(32);
  const ring = new EncryptionKeyRing({ currentKeyHex: key, currentVersion: 1 });
  vi.stubEnv("INSTAGRAM_MEDIA_ORIGIN", "https://media.example.org");
  vi.stubEnv("INSTAGRAM_MEDIA_KEY", "k".repeat(32));
  const mock = vi.fn(async (url: string, init: RequestInit) => {
    if (url.includes("api.telegram.org")) {
      const body = String(init.body);
      if (body.includes("limit"))
        return Response.json(
          { ok: false, error_code: 429, parameters: { retry_after: 120 } },
          { status: 429 },
        );
      if (body.includes("lost")) throw Error();
      return Response.json({ ok: true, result: { message_id: 2 } });
    }
    if (url.includes("api.vk.com"))
      return Response.json({ response: { post_id: 3 } });
    if (url.endsWith("/media")) {
      if (!String(init.body).includes("instagram-file")) throw Error();
      return Response.json({ id: "100" });
    }
    if (url.includes("status_code"))
      return Response.json({ status_code: "FINISHED" });
    if (url.endsWith("/media_publish")) return Response.json({ id: "101" });
    throw Error();
  });
  vi.stubGlobal("fetch", mock);
  const publisher = createPostPublisher({
    jobs,
    db,
    workerId: "test",
    logger: { info: () => {}, error: () => {} },
    env: { ENCRYPTION_KEY: key, ENCRYPTION_KEY_VERSION: 1 } as any,
  });
  for (const [body, type] of Object.entries({
    now: "telegram",
    future: "telegram",
    limit: "telegram",
    lost: "telegram",
    vk: "vk",
    ig: "instagram",
    missing: "instagram",
    disabled: "vk",
  })) {
    const id = randomUUID();
    const enc = encryptSecret(
      "fake-token",
      { organizationId: "a", integrationId: id, purpose: "channel-secret" },
      ring,
    );
    await pool.query(
      "insert into app.channels(id,organization_id,type,status,external_ref,encrypted_secret,key_version) values($1,'a',$2,$3,'123',$4,1)",
      [
        id,
        type,
        body === "disabled" ? "disabled" : "connected",
        enc.ciphertext,
      ],
    );
    const post = (
      await pool.query(
        "insert into app.posts(organization_id,channel_id,status,body,scheduled_at,media_url,media_kind) values('a',$1,'scheduled',$2,$3,'expired','image') returning id",
        [
          id,
          body,
          new Date(Date.now() + (body === "future" ? 900000 : -10000)),
        ],
      )
    ).rows[0];
    if (body === "ig") {
      const run = (
        await pool.query(
          "insert into app.ai_runs(organization_id,status,input,output) values('a','completed',$1,$2) returning id",
          [{ draft: post.id }, { url: "expired" }],
        )
      ).rows[0];
      await pool.query(
        "insert into app.generated_files values('a',$1,'image/jpeg',$2)",
        [run.id, Buffer.from("fixture")],
      );
    }
  }
  await jobs.start();
  try {
    await publisher.register();
    await publisher.dispatchDuePosts();
    const states = async () =>
      Object.fromEntries(
        (await pool.query("select body,status from app.posts")).rows.map(
          (x) => [x.body, x.status],
        ),
      );
    await vi.waitFor(
      async () =>
        expect(await states()).toEqual({
          now: "published",
          future: "scheduled",
          lost: "unknown",
          limit: "scheduled",
          vk: "published",
          ig: "published",
          missing: "failed",
          disabled: "failed",
        }),
      { timeout: 24000, interval: 300 },
    );
    await publisher.dispatchDuePosts();
    expect(mock).toHaveBeenCalledTimes(7);
    expect(
      (
        await pool.query(
          "select body from app.posts where attempts=0 and body='future'",
        )
      ).rowCount,
    ).toBe(1);
    expect(
      (
        await pool.query(
          "select body from app.posts where attempts=1 and scheduled_at>now() and body='limit'",
        )
      ).rowCount,
    ).toBe(1);
  } finally {
    await jobs.stop({ graceful: true, timeout: 2000 });
  }
});

it("runs the H3 webhook over loopback with signed raw bytes and rejects live or altered requests", async () => {
  const web = createRequire(
    new URL("../../apps/web/package.json", import.meta.url),
  );
  const h3 = createRequire(web.resolve("nuxt/package.json"))("h3");
  for (const name of [
    "defineEventHandler",
    "getHeader",
    "readRawBody",
    "createError",
  ])
    vi.stubGlobal(name, h3[name]);
  const secret = "whsec_fixture";
  vi.stubEnv("STRIPE_TEST_KEY", "sk_test_local");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
  vi.stubEnv("DATABASE_URL", url);
  vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("ENCRYPTION_KEY", "ab".repeat(32));
  const handler = (
    await import("../../apps/web/server/api/webhooks/stripe.post")
  ).default;
  const app = h3.createApp();
  app.use("/api/webhooks/stripe", handler);
  const server = createServer(h3.toNodeListener(app));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw Error();
  const localFetch = globalThis.fetch;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw Error("No outbound calls");
    }),
  );
  try {
    const send = async (live: boolean, change = false) => {
      const body = JSON.stringify(
        {
          id: "evt_http",
          livemode: live,
          type: "invoice.paid",
          data: { object: { subscription: "sub_unrelated" } },
        },
        null,
        2,
      );
      const t = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", secret)
        .update(t + "." + body)
        .digest("hex");
      const response = await localFetch(
        "http://127.0.0.1:" + addr.port + "/api/webhooks/stripe",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Stripe-Signature": "t=" + t + ",v1=" + sig,
          },
          body: body + (change ? " " : ""),
        },
      );
      return response.status;
    };
    expect(await send(false, true)).toBe(400);
    expect(await send(true)).toBe(400);
    expect(await Promise.all([send(false), send(false)])).toEqual([200, 200]);
    expect(
      (
        await pool.query(
          "select event_id from app.stripe_events where event_id='evt_http'",
        )
      ).rowCount,
    ).toBe(1);
  } finally {
    server.close();
  }
});
