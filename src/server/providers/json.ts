import "server-only";

export type JsonRecord = Record<string, unknown>;

export const asRecord = (value: unknown): JsonRecord =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : {};
export const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const asString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;
export const asNumber = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;
export const asBoolean = (value: unknown): boolean | undefined =>
  typeof value === "boolean" ? value : undefined;
export const asStringArray = (value: unknown): string[] =>
  asArray(value).filter((item): item is string => typeof item === "string" && item.trim() !== "");
export const asHttpsUrl = (value: unknown): string | undefined => {
  const text = asString(value);
  if (!text) return undefined;
  try {
    return new URL(text).protocol === "https:" ? text : undefined;
  } catch {
    return undefined;
  }
};
export const clamp01 = (value: number | undefined): number =>
  Math.min(1, Math.max(0, value ?? 0));
