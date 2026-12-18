export interface OpenRouterTextInput {
  apiKey: string;
  model: string;
  fallbackModels?: string[];
  appName: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
}

export type OpenRouterTextResult =
  | {
      kind: "complete";
      text: string;
      model: string;
      providerRequestId: string | null;
      promptTokens: number;
      completionTokens: number;
      costUsd: number;
    }
  | { kind: "rejected"; status: number; retryAfterSeconds: number | null }
  | { kind: "unknown"; safeError: string };

interface OpenRouterResponse {
  id?: string;
  model?: string;
  choices?: Array<{ message?: { content?: unknown } }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    cost?: number;
  };
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0)
    return Math.min(Math.ceil(seconds), 3600);
  const date = Date.parse(value);
  if (!Number.isFinite(date)) return null;
  return Math.min(Math.max(1, Math.ceil((date - Date.now()) / 1000)), 3600);
}

export async function generateOpenRouterText(
  input: OpenRouterTextInput,
  options: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<OpenRouterTextResult> {
  let response: Response;
  try {
    response = await (options.fetcher ?? fetch)(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${input.apiKey}`,
          "content-type": "application/json",
          "x-title": input.appName,
        },
        body: JSON.stringify({
          ...(input.fallbackModels?.length
            ? { models: [input.model, ...input.fallbackModels] }
            : { model: input.model }),
          messages: [
            { role: "system", content: input.systemPrompt },
            { role: "user", content: input.userPrompt },
          ],
          max_tokens: input.maxTokens,
          usage: { include: true },
          provider: { data_collection: "deny" },
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 45_000),
      },
    );
  } catch {
    return {
      kind: "unknown",
      safeError: "AI provider response could not be confirmed",
    };
  }

  if (response.status === 429) {
    return {
      kind: "rejected",
      status: 429,
      retryAfterSeconds: parseRetryAfter(response.headers.get("retry-after")),
    };
  }
  if (!response.ok) {
    if (response.status >= 400 && response.status < 500) {
      return {
        kind: "rejected",
        status: response.status,
        retryAfterSeconds: null,
      };
    }
    return {
      kind: "unknown",
      safeError: "AI provider response could not be confirmed",
    };
  }

  let body: OpenRouterResponse;
  try {
    body = (await response.json()) as OpenRouterResponse;
  } catch {
    return {
      kind: "unknown",
      safeError: "AI provider returned an unreadable response",
    };
  }

  const content = body.choices?.[0]?.message?.content;
  const promptTokens = body.usage?.prompt_tokens;
  const completionTokens = body.usage?.completion_tokens;
  const costUsd = body.usage?.cost;
  if (
    typeof content !== "string" ||
    !content.trim() ||
    !Number.isSafeInteger(promptTokens) ||
    !Number.isSafeInteger(completionTokens) ||
    typeof costUsd !== "number" ||
    !Number.isFinite(costUsd) ||
    costUsd < 0
  ) {
    return {
      kind: "unknown",
      safeError: "AI provider response did not include complete usage data",
    };
  }

  return {
    kind: "complete",
    text: content.trim(),
    model: typeof body.model === "string" ? body.model : input.model,
    providerRequestId: typeof body.id === "string" ? body.id : null,
    promptTokens: promptTokens as number,
    completionTokens: completionTokens as number,
    costUsd,
  };
}

/** A timed-out free request has no paid side effect, so it is safe to try
 * the reserved paid model even when the free provider's outcome is unknown. */
export async function generateOpenRouterTextWithFreeFallback(
  input: OpenRouterTextInput,
  options: {
    fetcher?: typeof fetch;
    freeTimeoutMs?: number;
    timeoutMs?: number;
  } = {},
): Promise<OpenRouterTextResult> {
  const { fallbackModels: _fallbackModels, ...request } = input;
  const free = await generateOpenRouterText(
    { ...request, model: "openrouter/free" },
    {
      ...(options.fetcher ? { fetcher: options.fetcher } : {}),
      timeoutMs: options.freeTimeoutMs ?? 20_000,
    },
  );
  if (free.kind === "complete") return free;
  if (
    free.kind === "rejected" &&
    ![404, 408, 429].includes(free.status) &&
    free.status < 500
  )
    return free;
  return generateOpenRouterText(request, {
    ...(options.fetcher ? { fetcher: options.fetcher } : {}),
    ...(options.timeoutMs !== undefined
      ? { timeoutMs: options.timeoutMs }
      : {}),
  });
}
