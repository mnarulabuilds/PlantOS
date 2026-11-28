import "server-only";
import { AppError } from "../lib/errors";

/** Best-effort client identifier for rate limiting. */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "anonymous";
}

/**
 * CSRF protection for state-changing/expensive endpoints: browsers always send
 * Origin on cross-site POSTs, so reject any request whose Origin isn't this
 * host (or an explicitly allowed origin). Requests without Origin (curl,
 * server-to-server) are allowed but still rate limited.
 */
export function assertSameOrigin(request: Request, allowedOrigins: string[] = []): void {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    throw new AppError("Cross-site requests are not allowed.", { code: "FORBIDDEN", status: 403 });
  }

  const origin = request.headers.get("origin");
  if (!origin) return;

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError("Invalid request origin.", { code: "FORBIDDEN", status: 403 });
  }
  if (originHost === host || allowedOrigins.includes(origin)) return;
  throw new AppError("Cross-origin requests are not allowed.", { code: "FORBIDDEN", status: 403 });
}
