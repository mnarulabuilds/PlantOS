import "server-only";
import { redactSensitiveText } from "./redact";

export interface RetryOptions {
  retries: number;
  timeoutMs: number;
  /** Base delay for exponential backoff. */
  backoffMs?: number;
  /** Aborts all attempts, e.g. when the client disconnects. */
  signal?: AbortSignal;
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>;
}

export class HttpError extends Error {
  constructor(readonly status: number, readonly body: string) {
    super(`Upstream responded with ${status}.`);
    this.name = "HttpError";
  }
}

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isAbort(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

/**
 * fetch with a per-attempt timeout and exponential backoff with jitter.
 * Retries network errors, timeouts and 408/425/429/5xx. `buildInit` is called
 * per attempt so request bodies (FormData streams) are never reused.
 */
export async function fetchWithRetry(
  url: string | URL,
  buildInit: () => RequestInit,
  options: RetryOptions,
): Promise<Response> {
  const sleep = options.sleep ?? defaultSleep;
  const backoffMs = options.backoffMs ?? 400;
  let lastError: unknown;

  for (let attempt = 0; attempt <= options.retries; attempt += 1) {
    if (options.signal?.aborted) throw options.signal.reason ?? new DOMException("Aborted", "AbortError");

    const timeout = AbortSignal.timeout(options.timeoutMs);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;

    try {
      const response = await fetch(url, { cache: "no-store", ...buildInit(), signal });
      if (response.ok) return response;
      const body = await response.text().catch(() => "");
      lastError = new HttpError(response.status, redactSensitiveText(body.slice(0, 500)));
      if (!RETRYABLE_STATUS.has(response.status)) throw lastError;
    } catch (error) {
      if (error instanceof HttpError && !RETRYABLE_STATUS.has(error.status)) throw error;
      // A client abort must stop immediately; a per-attempt timeout may retry.
      if (options.signal?.aborted) throw error;
      lastError = error;
      if (!isAbort(error) && !(error instanceof TypeError) && !(error instanceof HttpError)) throw error;
    }

    if (attempt < options.retries) {
      const delay = backoffMs * 2 ** attempt;
      await sleep(delay / 2 + Math.random() * (delay / 2));
    }
  }
  throw lastError;
}
