export type TelegramSendResult =
  | { kind: "published"; messageId: string }
  | { kind: "retry"; retryAfterSeconds: number }
  | { kind: "failed"; safeError: string }
  | { kind: "unknown"; safeError: string };

export interface TelegramSendInput {
  token: string;
  chatId: string;
  text: string;
}

type TelegramResponse = {
  ok?: boolean;
  result?: { message_id?: number };
  error_code?: number;
  parameters?: { retry_after?: number };
};

const MAX_TELEGRAM_TEXT_LENGTH = 4096;
const MAX_RETRY_AFTER_SECONDS = 3600;

export async function sendTelegramMessage(
  input: TelegramSendInput,
  options: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<TelegramSendResult> {
  if (input.text.length === 0 || input.text.length > MAX_TELEGRAM_TEXT_LENGTH) {
    return {
      kind: "failed",
      safeError: "Telegram text must contain 1–4096 characters",
    };
  }

  const fetcher = options.fetcher ?? fetch;
  let response: Response;
  try {
    response = await fetcher(
      `https://api.telegram.org/bot${input.token}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: input.chatId, text: input.text }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
      },
    );
  } catch {
    return {
      kind: "unknown",
      safeError: "Telegram request outcome could not be confirmed",
    };
  }

  let body: TelegramResponse;
  try {
    body = (await response.json()) as TelegramResponse;
  } catch {
    return {
      kind: "unknown",
      safeError: "Telegram returned an unreadable response",
    };
  }

  const messageId = body.result?.message_id;
  if (
    response.ok &&
    body.ok === true &&
    typeof messageId === "number" &&
    Number.isSafeInteger(messageId)
  ) {
    return { kind: "published", messageId: String(messageId) };
  }

  const errorCode = body.error_code ?? response.status;
  if (errorCode === 429) {
    const retryAfter = body.parameters?.retry_after;
    if (Number.isSafeInteger(retryAfter) && retryAfter! > 0) {
      return {
        kind: "retry",
        retryAfterSeconds: Math.min(retryAfter!, MAX_RETRY_AFTER_SECONDS),
      };
    }
    return { kind: "retry", retryAfterSeconds: 30 };
  }

  if (errorCode >= 400 && errorCode < 500) {
    return {
      kind: "failed",
      safeError: `Telegram rejected the request (${errorCode})`,
    };
  }

  return {
    kind: "unknown",
    safeError: "Telegram request outcome could not be confirmed",
  };
}
