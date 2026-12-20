import "server-only";
import { redactSensitiveText, redactSensitiveValue } from "./redact";

type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SECRET_KEYS = /key|secret|token|authorization|password|cookie/i;

function minimumLevel(): number {
  const configured = (process.env.LOG_LEVEL ?? "").toLowerCase() as Level;
  if (configured in LEVELS) return LEVELS[configured];
  return process.env.NODE_ENV === "test" ? LEVELS.error + 1 : LEVELS.info;
}

function redact(fields: Fields): Fields {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      SECRET_KEYS.test(key) ? "[redacted]" : redactSensitiveValue(value),
    ]),
  );
}

/**
 * Structured JSON logger. Output is one JSON object per line so any log
 * drain (Vercel, Datadog, CloudWatch, Loki) can index it. Swap `write` for a
 * Sentry/OpenTelemetry exporter if you need error aggregation.
 */
function write(level: Level, message: string, fields: Fields = {}): void {
  if (LEVELS[level] < minimumLevel()) return;
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    message: redactSensitiveText(message),
    service: "plantos",
    ...redact(fields),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (message: string, fields?: Fields) => write("debug", message, fields),
  info: (message: string, fields?: Fields) => write("info", message, fields),
  warn: (message: string, fields?: Fields) => write("warn", message, fields),
  error: (message: string, fields?: Fields) => write("error", message, fields),
};
