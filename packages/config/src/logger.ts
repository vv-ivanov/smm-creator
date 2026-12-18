import { pino, type Logger, type LoggerOptions } from "pino";

export const redactionPaths = [
  "password",
  "passwordConfirmation",
  "secret",
  "token",
  "accessToken",
  "refreshToken",
  "idToken",
  "apiKey",
  "authorization",
  "cookie",
  "req.headers.authorization",
  "req.headers.cookie",
  "headers.authorization",
  "headers.cookie",
  "body.password",
  "body.passwordConfirmation",
  "body.secret",
  "body.token",
  "context.password",
  "context.secret",
  "context.token",
  "*.password",
  "*.secret",
  "*.token",
  "*.apiKey",
  "*.*.password",
  "*.*.secret",
  "*.*.token",
  "*.*.apiKey",
];

export function createLogger(options: LoggerOptions = {}): Logger {
  const { redact: _redact, ...rest } = options;
  return pino({
    level: process.env.LOG_LEVEL ?? "info",
    base: { service: options.name ?? "ai-office" },
    timestamp: pino.stdTimeFunctions.isoTime,
    ...rest,
    redact: {
      paths: redactionPaths,
      censor: "[Redacted]",
      remove: false,
    },
  });
}
