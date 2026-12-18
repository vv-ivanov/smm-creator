import { createError, type H3Event } from "h3";
import { DomainError } from "@ai-office/core";
import { ZodError } from "zod";

export function badRequest(message: string, details?: unknown) {
  return createError({ statusCode: 400, statusMessage: message, data: { code: "VALIDATION_FAILED", details } });
}

export function conflict(message = "Resource state conflict") {
  return createError({ statusCode: 409, statusMessage: message, data: { code: "CONFLICT" } });
}

export function unwrapError(error: unknown): never {
  if (error instanceof DomainError) {
    throw createError({ statusCode: error.statusCode, statusMessage: error.message, data: { code: error.code } });
  }
  if (error instanceof ZodError) {
    throw createError({ statusCode: 400, statusMessage: "Validation failed", data: { code: "VALIDATION_FAILED", details: error.flatten() } });
  }
  throw error;
}

export function requestId(event: H3Event): string {
  return event.context.requestId || crypto.randomUUID();
}
