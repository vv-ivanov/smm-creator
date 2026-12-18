import { describe, expect, it, vi } from "vitest";
import { sendTelegramMessage } from "./telegram";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe("sendTelegramMessage", () => {
  const input = { token: "secret-token", chatId: "@channel", text: "hello" };

  it("returns the Telegram message id on success", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ ok: true, result: { message_id: 42 } }));

    await expect(sendTelegramMessage(input, { fetcher })).resolves.toEqual({
      kind: "published",
      messageId: "42",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.telegram.org/botsecret-token/sendMessage",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("uses Telegram retry_after for rate limits", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        response(
          { ok: false, error_code: 429, parameters: { retry_after: 12 } },
          429,
        ),
      );

    await expect(sendTelegramMessage(input, { fetcher })).resolves.toEqual({
      kind: "retry",
      retryAfterSeconds: 12,
    });
  });

  it("caps excessive retry_after values", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        response(
          { ok: false, error_code: 429, parameters: { retry_after: 9000 } },
          429,
        ),
      );

    await expect(sendTelegramMessage(input, { fetcher })).resolves.toEqual({
      kind: "retry",
      retryAfterSeconds: 3600,
    });
  });

  it("does not retry explicit client errors", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ ok: false, error_code: 403 }, 403));

    await expect(sendTelegramMessage(input, { fetcher })).resolves.toEqual({
      kind: "failed",
      safeError: "Telegram rejected the request (403)",
    });
  });

  it("marks transport failures as unknown to avoid duplicate posts", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error("secret-bearing URL"));

    await expect(sendTelegramMessage(input, { fetcher })).resolves.toEqual({
      kind: "unknown",
      safeError: "Telegram request outcome could not be confirmed",
    });
  });

  it("marks malformed or server responses as unknown", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ ok: false, error_code: 500 }, 500));

    await expect(
      sendTelegramMessage(input, { fetcher }),
    ).resolves.toMatchObject({
      kind: "unknown",
    });
  });

  it("rejects text that exceeds Telegram's limit without a network request", async () => {
    const fetcher = vi.fn<typeof fetch>();

    await expect(
      sendTelegramMessage({ ...input, text: "a".repeat(4097) }, { fetcher }),
    ).resolves.toEqual({
      kind: "failed",
      safeError: "Telegram text must contain 1–4096 characters",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
