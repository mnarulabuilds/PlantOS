import "server-only";
import type { ServerConfig } from "../config";
import { PerenualProvider } from "./perenual";
import { PlantIdProvider } from "./plantId";
import { PlantNetProvider } from "./plantNet";
import type { CareProvider, IdentificationProvider } from "./types";

/** Configured identification providers in priority order. */
export function getIdentificationProviders(config: ServerConfig): IdentificationProvider[] {
  const http = { timeoutMs: config.providerTimeoutMs, retries: config.providerRetries };
  const providers: IdentificationProvider[] = [];
  if (config.plantIdApiKey) providers.push(new PlantIdProvider(config.plantIdApiKey, http));
  if (config.plantNetApiKey) {
    providers.push(new PlantNetProvider(config.plantNetApiKey, config.plantNetProject, http));
  }
  return providers;
}

export function getCareProvider(config: ServerConfig): CareProvider | null {
  if (!config.perenualApiKey) return null;
  return new PerenualProvider(config.perenualApiKey, {
    timeoutMs: Math.min(config.providerTimeoutMs, 15_000),
    retries: config.providerRetries,
  });
}

export function providerStatus(config: ServerConfig) {
  return {
    plantId: { configured: Boolean(config.plantIdApiKey), role: "identification" },
    plantNet: { configured: Boolean(config.plantNetApiKey), role: "identification" },
    perenual: { configured: Boolean(config.perenualApiKey), role: "care" },
  } as const;
}
