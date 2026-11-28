import { NextResponse } from "next/server";
import { getRateLimiter } from "../../../src/server/rateLimit";
import { assertSameOrigin, clientKey } from "../../../src/server/requestGuards";
import { logger } from "../../../src/server/logger";
import { getServerConfig } from "../../../src/server/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8 * 1024;
const EVENT_TYPES = new Set(["web-vital", "error", "event"]);

function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 3) return undefined;
  if (typeof value === "string") return value.slice(0, 500);
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitize(item, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 30)
        .map(([key, item]) => [key.slice(0, 50), sanitize(item, depth + 1)]),
    );
  }
  return undefined;
}

/** POST /api/telemetry — receives Web Vitals and client errors via sendBeacon. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request, getServerConfig().allowedOrigins);
  } catch {
    return new NextResponse(null, { status: 403 });
  }
  if (!getRateLimiter("telemetry", 120).check(clientKey(request)).allowed) {
    return new NextResponse(null, { status: 429 });
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const record = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const type = typeof record.type === "string" ? record.type : "";
  if (!EVENT_TYPES.has(type)) return new NextResponse(null, { status: 400 });

  const level = type === "error" ? "error" : "info";
  logger[level](`client.${type}`, { client: sanitize(record) as Record<string, unknown> });
  return new NextResponse(null, { status: 204 });
}
