import "server-only";
import { NextResponse } from "next/server";
import { AppError, RateLimitError } from "../lib/errors";
import { logger } from "./logger";
import { redactSensitiveText } from "./redact";

const NO_STORE = { "Cache-Control": "no-store" };

export function jsonOk<T>(body: T, init: { headers?: Record<string, string> } = {}) {
  return NextResponse.json(body, { headers: { ...NO_STORE, ...init.headers } });
}

/** Map any thrown value to a safe JSON error response; never leaks internals. */
export function jsonError(error: unknown, requestId?: string) {
  if (error instanceof AppError) {
    const headers: Record<string, string> = { ...NO_STORE };
    if (requestId) headers["X-Request-Id"] = requestId;
    if (error instanceof RateLimitError) headers["Retry-After"] = String(error.retryAfterSeconds);
    return NextResponse.json(error.toJSON(), { status: error.status, headers });
  }
  logger.error("api.unhandled", {
    requestId,
    error: redactSensitiveText(error instanceof Error ? error.message : String(error)),
    stack: error instanceof Error && error.stack ? redactSensitiveText(error.stack) : undefined,
  });
  return NextResponse.json(
    { error: "Something went wrong. Please try again.", code: "UNKNOWN", retryable: true },
    { status: 500, headers: NO_STORE },
  );
}
