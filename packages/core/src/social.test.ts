import { afterEach, expect, it, vi } from "vitest";
import { feedback, publishSocial, verifySocial, verifyTikTok } from "./social";
const account = { type: "vk", externalRef: "123", secret: "fake" };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("does not retry ambiguous submissions", async () => {
  const mock = vi.fn().mockRejectedValue(Error());
  vi.stubGlobal("fetch", mock);
  expect((await publishSocial(account, "post", null, null)).kind).toBe(
    "unknown",
  );
  expect(mock).toHaveBeenCalledTimes(1);
});
it("requires a VK post id", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ response: { post_id: 42 } }),
  );
  expect(await publishSocial(account, "post", null, null)).toEqual({
    kind: "published",
    messageId: "42",
  });
});
it("uploads a generated JPEG to VK before creating the wall post", async () => {
  const fetcher = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://media.example.org/image")
      return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
        headers: { "content-type": "image/jpeg" },
      });
    if (url.includes("photos.getWallUploadServer"))
      return Response.json({
        response: { upload_url: "https://up.vk.com/photo" },
      });
    if (url === "https://up.vk.com/photo") {
      expect(init?.body).toBeInstanceOf(FormData);
      return Response.json({ server: 1, photo: "{}", hash: "hash" });
    }
    if (url.includes("photos.saveWallPhoto"))
      return Response.json({ response: [{ owner_id: -123, id: 45 }] });
    if (url.includes("wall.post"))
      return Response.json({ response: { post_id: 67 } });
    throw new Error(url);
  });
  vi.stubGlobal("fetch", fetcher);
  await expect(
    publishSocial(
      account,
      "New product",
      "https://media.example.org/image",
      "image",
    ),
  ).resolves.toEqual({ kind: "published", messageId: "67" });
  const wallCall = fetcher.mock.calls.at(-1);
  expect(
    new URLSearchParams(String(wallCall?.[1]?.body)).get("attachments"),
  ).toBe("photo-123_45");
});
it("uploads generated MP4 to VK before creating the wall post", async () => {
  const fetcher = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://media.example.org/video")
      return new Response(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), {
        headers: { "content-type": "video/mp4" },
      });
    if (url.includes("video.save"))
      return Response.json({
        response: {
          upload_url: "https://up.vk.com/video",
          owner_id: -123,
          video_id: 89,
        },
      });
    if (url === "https://up.vk.com/video") {
      expect(init?.body).toBeInstanceOf(FormData);
      return Response.json({ response: 1 });
    }
    if (url.includes("wall.post"))
      return Response.json({ response: { post_id: 90 } });
    throw new Error(url);
  });
  vi.stubGlobal("fetch", fetcher);
  await expect(
    publishSocial(
      account,
      "A short video",
      "https://media.example.org/video",
      "video",
    ),
  ).resolves.toEqual({ kind: "published", messageId: "90" });
  const wallCall = fetcher.mock.calls.at(-1);
  expect(
    new URLSearchParams(String(wallCall?.[1]?.body)).get("attachments"),
  ).toBe("video-123_89");
});
it("does not publish Instagram without an asset", async () => {
  const mock = vi.fn();
  vi.stubGlobal("fetch", mock);
  expect(
    (await publishSocial({ ...account, type: "instagram" }, "post", null, null))
      .kind,
  ).toBe("failed");
  expect(mock).not.toHaveBeenCalled();
});
it("never substitutes VK wall comments for reviews", async () => {
  await expect(feedback(account)).rejects.toThrow();
});
it("verifies and publishes a Facebook page text post", async () => {
  vi.stubGlobal("fetch", async (url: string) =>
    url.includes("fields=id,name")
      ? Response.json({ id: "123", name: "Shop Page" })
      : Response.json({ id: "123_456" }),
  );
  await expect(
    verifySocial({ ...account, type: "facebook" }),
  ).resolves.toBeUndefined();
  expect(
    await publishSocial({ ...account, type: "facebook" }, "hello", null, null),
  ).toEqual({ kind: "published", messageId: "123_456" });
});
it("does not publish Facebook media without a public URL", async () => {
  const mock = vi.fn();
  vi.stubGlobal("fetch", mock);
  expect(
    (
      await publishSocial(
        { ...account, type: "facebook" },
        "hello",
        null,
        "image",
      )
    ).kind,
  ).toBe("failed");
  expect(mock).not.toHaveBeenCalled();
});
it("publishes TikTok video via refresh, creator info, init and poll", async () => {
  vi.stubEnv("TIKTOK_CLIENT_KEY", "ck");
  vi.stubEnv("TIKTOK_CLIENT_SECRET", "cs");
  vi.stubEnv("TIKTOK_POLL_DELAY_MS", "0");
  const rotated: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.includes("/oauth/token/"))
      return Response.json({
        access_token: "at",
        refresh_token: "rt2",
        open_id: "open1",
      });
    if (url.includes("userinfo") || url.includes("user/info"))
      return Response.json({
        data: { user: { open_id: "open1", display_name: "Creator" } },
      });
    if (url.includes("creator_info/query"))
      return Response.json({
        data: {
          privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"],
          duet_disabled: false,
          comment_disabled: false,
          stitch_disabled: false,
        },
      });
    if (url.includes("video/init"))
      return Response.json({ data: { publish_id: "pub1" } });
    if (url.includes("status/fetch"))
      return Response.json({
        data: {
          status: "PUBLISH_COMPLETE",
          publicaly_available_post_id: "post99",
        },
      });
    throw new Error(url);
  });
  await expect(
    verifyTikTok({ type: "tiktok", externalRef: "open1", secret: "rt1" }),
  ).resolves.toEqual({ openId: "open1", displayName: "Creator" });
  expect(
    await publishSocial(
      { type: "tiktok", externalRef: "open1", secret: "rt1" },
      "my video",
      "https://cdn.example.com/v.mp4",
      "video",
      {
        onSecretRotated: async (s) => {
          rotated.push(s);
        },
      },
    ),
  ).toEqual({ kind: "published", messageId: "post99" });
  expect(rotated).toEqual(["rt2"]);
});
it("does not publish TikTok without a video asset", async () => {
  const mock = vi.fn();
  vi.stubGlobal("fetch", mock);
  expect(
    (
      await publishSocial(
        { type: "tiktok", externalRef: "open1", secret: "rt1" },
        "text only",
        null,
        null,
      )
    ).kind,
  ).toBe("failed");
  expect(mock).not.toHaveBeenCalled();
});

it("verifies Threads and publishes text through a container", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: "123", username: "creator" }))
    .mockResolvedValueOnce(Response.json({ id: "456" }))
    .mockResolvedValueOnce(Response.json({ id: "789" }));
  vi.stubGlobal("fetch", fetcher);
  const threads = { ...account, type: "threads" };
  await expect(verifySocial(threads)).resolves.toBeUndefined();
  await expect(publishSocial(threads, "hello", null, "image")).resolves.toEqual(
    { kind: "published", messageId: "789" },
  );
  expect(fetcher.mock.calls[1]![0]).toBe(
    "https://graph.threads.net/v1.0/123/threads",
  );
  expect(fetcher.mock.calls[1]![1].body.get("media_type")).toBe("TEXT");
  expect(fetcher.mock.calls[2]![1].body.get("creation_id")).toBe("456");
});
it("treats a lost Threads publish response as ambiguous", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ id: "456" }))
      .mockRejectedValueOnce(Error()),
  );
  expect(
    (await publishSocial({ ...account, type: "threads" }, "hello", null, null))
      .kind,
  ).toBe("unknown");
});
it("rejects oversized Threads text before sending", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  expect(
    (
      await publishSocial(
        { ...account, type: "threads" },
        "x".repeat(501),
        null,
        null,
      )
    ).kind,
  ).toBe("failed");
  expect(fetcher).not.toHaveBeenCalled();
});
