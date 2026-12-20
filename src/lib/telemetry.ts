/**
 * Lightweight client telemetry. Events are batched-free and fire-and-forget
 * via sendBeacon to /api/telemetry, which writes structured logs. To use
 * Sentry or another vendor, replace `send` — callers don't change.
 */

type TelemetryPayload =
  | { type: "error"; message: string; code?: string; name?: string; context?: Record<string, unknown> }
  | { type: "event"; name: string; data?: Record<string, unknown> }
  | { type: "web-vital"; name: string; value: number; rating?: string; id: string };

const ENDPOINT = "/api/telemetry";

function enabled(): boolean {
  return typeof window !== "undefined" && process.env.NODE_ENV === "production";
}

function send(payload: TelemetryPayload & { path?: string; at?: string }): void {
  if (!enabled()) return;
  try {
    const body = JSON.stringify({ ...payload, path: window.location.pathname, at: new Date().toISOString() });
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon?.(ENDPOINT, blob)) return;
    void fetch(ENDPOINT, { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } })
      .catch(() => undefined);
  } catch {
    // Telemetry must never break the app.
  }
}

export function reportError(error: unknown, context?: Record<string, unknown>): void {
  const record = error as { message?: unknown; code?: unknown; name?: unknown };
  send({
    type: "error",
    message: typeof record?.message === "string" ? record.message : String(error),
    code: typeof record?.code === "string" ? record.code : undefined,
    name: typeof record?.name === "string" ? record.name : undefined,
    context,
  });
}

export function reportEvent(name: string, data?: Record<string, unknown>): void {
  send({ type: "event", name, data });
}

export function reportWebVital(metric: { name: string; value: number; rating?: string; id: string }): void {
  send({ type: "web-vital", name: metric.name, value: metric.value, rating: metric.rating, id: metric.id });
}
