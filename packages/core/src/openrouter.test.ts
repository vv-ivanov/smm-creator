import { describe, expect, it, vi } from "vitest";
import {
  generateOpenRouterText,
  generateOpenRouterTextWithFreeFallback,
} from "./openrouter";

function response(
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    ...(headers ? { headers } : {}),
  });
}

const input = {
  apiKey: "server-only-test-key",
  model: "qwen/qwen3.5-flash-20260224",
  appName: "AI Office",
  systemPrompt: "Write a useful post.",
  userPrompt: "A furniture store launching a new collection.",
  maxTokens: 800,
};

describe("generateOpenRouterText", () => {
  it("returns generated text and actual usage cost", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        id: "gen-1",
        model: input.model,
        choices: [{ message: { content: "  Новый диван уже в продаже.  " } }],
        usage: { prompt_tokens: 40, completion_tokens: 9, cost: 0.0000042 },
      }),
    );

    const result = await generateOpenRouterText(input, { fetcher });
    expect(result).toEqual({
      kind: "complete",
      text: "Новый диван уже в продаже.",
      model: input.model,
      providerRequestId: "gen-1",
      promptTokens: 40,
      completionTokens: 9,
      costUsd: 0.0000042,
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://openrouter.ai/api/v1/chat/completions",
      expect.objectContaining({ method: "POST" }),
    );
    const requestBody = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(requestBody.usage).toEqual({ include: true });
    expect(requestBody.provider).toEqual({ data_collection: "deny" });
  });

  it("requests free routing with a paid fallback in a single request", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        id: "gen-free",
        model: "example/model:free",
        choices: [{ message: { content: "Post" } }],
        usage: { prompt_tokens: 40, completion_tokens: 9, cost: 0 },
      }),
    );
    const result = await generateOpenRouterText(
      { ...input, model: "openrouter/free", fallbackModels: [input.model] },
      { fetcher },
    );
    expect(result).toMatchObject({
      kind: "complete",
      model: "example/model:free",
      costUsd: 0,
    });
    const payload = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(payload.models).toEqual(["openrouter/free", input.model]);
    expect(payload.model).toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("records the paid model and its cost when the router falls back", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        id: "gen-paid",
        model: input.model,
        choices: [{ message: { content: "Post" } }],
        usage: { prompt_tokens: 40, completion_tokens: 9, cost: 0.0007 },
      }),
    );
    await expect(
      generateOpenRouterText(
        { ...input, model: "openrouter/free", fallbackModels: [input.model] },
        { fetcher },
      ),
    ).resolves.toMatchObject({
      kind: "complete",
      model: input.model,
      costUsd: 0.0007,
    });
  });

  it("returns the rate limit delay without exposing provider details", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response({ error: "private provider message" }, 429, {
        "retry-after": "15",
      }),
    );

    await expect(generateOpenRouterText(input, { fetcher })).resolves.toEqual({
      kind: "rejected",
      status: 429,
      retryAfterSeconds: 15,
    });
  });

  it("does not retry or leak key errors", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        response({ error: "secret-containing provider response" }, 401),
      );

    await expect(generateOpenRouterText(input, { fetcher })).resolves.toEqual({
      kind: "rejected",
      status: 401,
      retryAfterSeconds: null,
    });
  });

  it("marks transport failures as unknown", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error(input.apiKey));

    await expect(generateOpenRouterText(input, { fetcher })).resolves.toEqual({
      kind: "unknown",
      safeError: "AI provider response could not be confirmed",
    });
  });

  it("requires provider usage cost for budget accounting", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        choices: [{ message: { content: "Draft" } }],
        usage: { prompt_tokens: 10, completion_tokens: 4 },
      }),
    );

    await expect(generateOpenRouterText(input, { fetcher })).resolves.toEqual({
      kind: "unknown",
      safeError: "AI provider response did not include complete usage data",
    });
  });
});

describe("free text fallback", () => {
  it("falls back to the paid model when the free request times out", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(Error("timeout"))
      .mockResolvedValueOnce(
        response({
          model: input.model,
          choices: [{ message: { content: "Post" } }],
          usage: { prompt_tokens: 40, completion_tokens: 9, cost: 0.0007 },
        }),
      );
    const result = await generateOpenRouterTextWithFreeFallback(input, {
      fetcher,
    });
    expect(result).toMatchObject({
      kind: "complete",
      model: input.model,
      costUsd: 0.0007,
    });
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).model).toBe(
      "openrouter/free",
    );
    expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body)).model).toBe(
      input.model,
    );
  });
  it("does not retry authentication failures with the paid model", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({}, 401));
    expect(
      await generateOpenRouterTextWithFreeFallback(input, { fetcher }),
    ).toMatchObject({ kind: "rejected", status: 401 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
