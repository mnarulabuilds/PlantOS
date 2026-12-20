/**
 * Remove query strings, API keys, and bearer tokens from loggable text.
 * Provider URLs such as Pl@ntNet `?api-key=` and Perenual `?key=` must never
 * appear in logs.
 */
const SENSITIVE_QUERY =
  /([?&](?:api[-_]?key|key|token|secret|signature|password|auth|access_token)=)[^&\s]*/gi;
const SENSITIVE_ASSIGNMENT =
  /((?:api[-_]?key|authorization|bearer|token|secret|password)\s*[:=]\s*)([^\s,;&]+)/gi;

export function redactSensitiveText(value: string): string {
  return value.replace(/\b(Bearer|Basic)\s+[^\s,;]+/gi, "$1 [redacted]").replace(SENSITIVE_QUERY, "$1[redacted]").replace(SENSITIVE_ASSIGNMENT, "$1[redacted]");
}

export function redactSensitiveValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (typeof value === "string") return redactSensitiveText(value);
  if (Array.isArray(value)) return value.map((item) => redactSensitiveValue(item, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        /key|secret|token|authorization|password|cookie/i.test(key) ? "[redacted]" : redactSensitiveValue(item, depth + 1),
      ]),
    );
  }
  return value;
}
