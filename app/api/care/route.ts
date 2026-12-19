import type { CareInfo } from "../../../src/features/identification/types";
import { AppError, ProviderUnavailableError, RateLimitError } from "../../../src/lib/errors";
import { jsonError, jsonOk } from "../../../src/server/apiResponse";
import { TtlCache } from "../../../src/server/cache";
import { getServerConfig } from "../../../src/server/config";
import { logger } from "../../../src/server/logger";
import { getCareProvider } from "../../../src/server/providers/registry";
import { getRateLimiter } from "../../../src/server/rateLimit";
import { assertSameOrigin, clientKey } from "../../../src/server/requestGuards";
import { redactSensitiveText } from "../../../src/server/redact";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Care data changes rarely; cache per instance to save provider quota.
const careCache = new TtlCache<CareInfo | null>(500, 24 * 60 * 60 * 1000);

/** GET /api/care?name=<scientific or common name> */
export async function GET(request: Request) {
  try {
    const config = getServerConfig();
    assertSameOrigin(request, config.allowedOrigins);
    const limit = getRateLimiter("care", config.careRateLimitPerMinute).check(clientKey(request));
    if (!limit.allowed) throw new RateLimitError(limit.retryAfterSeconds);

    const name = new URL(request.url).searchParams.get("name")?.trim();
    if (!name || name.length > 120) {
      throw new AppError("Provide a plant name of 1–120 characters.", { code: "BAD_REQUEST", status: 400 });
    }

    const provider = getCareProvider(config);
    if (!provider) {
      throw new AppError("Care information is not configured.", { code: "PROVIDER_NOT_CONFIGURED", status: 503 });
    }

    const key = name.toLocaleLowerCase();
    const cached = careCache.get(key);
    const care =
      cached !== undefined
        ? cached
        : await provider.getCare(name, { signal: request.signal }).catch((error: unknown) => {
            logger.warn("provider.care.failed", {
              provider: provider.id,
              error: redactSensitiveText(String(error)),
            });
            throw new ProviderUnavailableError("Care information is temporarily unavailable.");
          });
    if (cached === undefined) careCache.set(key, care);

    if (!care) {
      throw new AppError("No care information found for this plant.", { code: "DETECTION_NOT_FOUND", status: 404 });
    }
    return jsonOk(care);
  } catch (error) {
    return jsonError(error);
  }
}
