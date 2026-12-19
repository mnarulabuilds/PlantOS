import "server-only";
import type { IdentificationResult } from "../features/identification/types";
import {
  AppError,
  DetectionNotFoundError,
  ProviderNotConfiguredError,
  ProviderUnavailableError,
} from "../lib/errors";
import { logger } from "./logger";
import { redactSensitiveText } from "./redact";
import type { IdentificationImage, IdentificationProvider } from "./providers/types";

export interface IdentifyOptions {
  signal?: AbortSignal;
  requestId?: string;
}

/**
 * Try providers in priority order. A provider that errors falls through to
 * the next; a provider that answers "no match" is also followed by the next,
 * since providers cover different floras. Only when every provider has been
 * tried do we return a typed failure.
 */
export async function identifyWithProviders(
  providers: IdentificationProvider[],
  image: IdentificationImage,
  options: IdentifyOptions = {},
): Promise<IdentificationResult> {
  if (!providers.length) throw new ProviderNotConfiguredError();

  let failures = 0;
  for (const provider of providers) {
    const started = Date.now();
    try {
      const result = await provider.identify(image, { signal: options.signal });
      logger.info("provider.identify", {
        requestId: options.requestId,
        provider: provider.id,
        durationMs: Date.now() - started,
        matched: Boolean(result),
        topConfidence: result?.matches[0]?.confidence,
      });
      if (result) return result;
    } catch (error) {
      if (options.signal?.aborted) throw error;
      failures += 1;
      logger.warn("provider.identify.failed", {
        requestId: options.requestId,
        provider: provider.id,
        durationMs: Date.now() - started,
        error: redactSensitiveText(error instanceof Error ? error.message : String(error)),
        status: error instanceof Object && "status" in error ? (error as { status: unknown }).status : undefined,
      });
    }
  }

  if (failures === providers.length) throw new ProviderUnavailableError();
  throw new DetectionNotFoundError(
    "No plant species matched this photo. Try a closer, well-lit photo of a leaf or flower.",
  );
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
