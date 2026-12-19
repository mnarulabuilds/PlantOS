import "server-only";
import { AppError } from "../lib/errors";

function envFlag(name: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env[name]?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}

/** True only when the process sits behind a reverse proxy that overwrites forwarding headers. */
export function trustsProxy(env: NodeJS.ProcessEnv = process.env): boolean {
  return envFlag("TRUST_PROXY", env);
}

function firstForwardedAddress(request: Request): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;
  return undefined;
}

/**
 * Rate-limit key. Raw `x-forwarded-for` / `x-real-ip` are ignored unless
 * `TRUST_PROXY` is set, because any client can spoof those headers.
 * Vercel overwrites those headers, so `VERCEL=1` is treated as a trusted proxy.
 */
export function clientKey(request: Request, env: NodeJS.ProcessEnv = process.env): string {
  if (trustsProxy(env) || env.VERCEL === "1") {
    const forwarded = firstForwardedAddress(request);
    if (forwarded) return forwarded;
  }
  const host = request.headers.get("host")?.trim().toLowerCase();
  return host ? `direct:${host}` : "direct";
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

  const host = trustsProxy()
    ? (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))
    : request.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError("Invalid request origin.", { code: "FORBIDDEN", status: 403 });
  }
  if (originHost === host || allowedOrigins.includes(origin)) return;
  throw new AppError("Cross-origin requests are not allowed.", { code: "FORBIDDEN", status: 403 });
}
