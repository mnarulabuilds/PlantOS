import "server-only";

/**
 * Typed, server-only configuration. Provider keys are read here and nowhere
 * else; they are never exposed through NEXT_PUBLIC_* variables.
 */
export interface ServerConfig {
  plantIdApiKey?: string;
  plantNetApiKey?: string;
  plantNetProject: string;
  perenualApiKey?: string;
  providerTimeoutMs: number;
  providerRetries: number;
  identifyRateLimitPerMinute: number;
  careRateLimitPerMinute: number;
  /** Extra origins allowed to call the API, e.g. a preview deployment. */
  allowedOrigins: string[];
  /** When true, rate limiting may use proxy forwarding headers. */
  trustProxy: boolean;
}

function readInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (!value || !/^-?\d+$/.test(value.trim())) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function readSecret(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function getServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    plantIdApiKey: readSecret(env.PLANT_ID_API_KEY),
    plantNetApiKey: readSecret(env.PLANTNET_API_KEY),
    plantNetProject: readSecret(env.PLANTNET_PROJECT) ?? "all",
    perenualApiKey: readSecret(env.PERENUAL_API_KEY),
    providerTimeoutMs: readInt(env.PROVIDER_TIMEOUT_MS, 20_000, 1_000, 60_000),
    providerRetries: readInt(env.PROVIDER_RETRIES, 2, 0, 5),
    identifyRateLimitPerMinute: readInt(env.IDENTIFY_RATE_LIMIT_PER_MINUTE, 10, 1, 1_000),
    careRateLimitPerMinute: readInt(env.CARE_RATE_LIMIT_PER_MINUTE, 30, 1, 1_000),
    allowedOrigins: (env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    trustProxy: ["1", "true", "yes"].includes((env.TRUST_PROXY ?? "").trim().toLowerCase()),
  };
}
