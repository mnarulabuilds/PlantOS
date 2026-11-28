import "server-only";
import type { IdentificationResult, SpeciesMatch } from "../../features/identification/types";
import { fetchWithRetry } from "../http";
import type { IdentificationImage, IdentificationProvider, ProviderRequestOptions } from "./types";
import {
  asArray,
  asBoolean,
  asHttpsUrl,
  asNumber,
  asRecord,
  asString,
  asStringArray,
  clamp01,
} from "./json";

const ENDPOINT = "https://plant.id/api/v3/identification";
const DETAILS = [
  "common_names",
  "url",
  "description",
  "taxonomy",
  "image",
  "synonyms",
  "edible_parts",
  "propagation_methods",
].join(",");

export function normalizePlantIdResponse(value: unknown, now = new Date()): IdentificationResult | null {
  const result = asRecord(asRecord(value).result);
  const suggestions = asArray(asRecord(result.classification).suggestions);

  const matches: SpeciesMatch[] = suggestions.slice(0, 5).map((raw) => {
    const suggestion = asRecord(raw);
    const details = asRecord(suggestion.details);
    const taxonomy = asRecord(details.taxonomy);
    const commonNames = asStringArray(details.common_names);
    const scientificName = asString(suggestion.name);
    return {
      name: commonNames[0] ?? scientificName ?? "Unknown plant",
      scientificName,
      commonNames,
      family: asString(taxonomy.family),
      genus: asString(taxonomy.genus),
      confidence: clamp01(asNumber(suggestion.probability)),
      description: asString(asRecord(details.description).value),
      referenceImageUrl: asHttpsUrl(asRecord(details.image).value),
      infoUrl: asHttpsUrl(details.url),
      edibleParts: asStringArray(details.edible_parts),
      propagationMethods: asStringArray(details.propagation_methods),
      synonyms: asStringArray(details.synonyms),
    };
  });

  if (!matches.length) return null;

  const isPlant = asRecord(result.is_plant);
  const isHealthy = asRecord(result.is_healthy);
  const disease = asRecord(result.disease);
  const issues = asArray(disease.suggestions)
    .slice(0, 5)
    .map((raw) => {
      const item = asRecord(raw);
      return {
        name: asString(item.name) ?? "Unknown issue",
        probability: asNumber(item.probability),
        nonHarmful: asBoolean(asRecord(item.details).non_harmful ?? item.non_harmful),
      };
    });
  const healthy = asBoolean(isHealthy.binary);

  return {
    source: "plant-id",
    sourceName: "Plant.id",
    matches,
    isPlant:
      asBoolean(isPlant.binary) !== undefined
        ? { binary: isPlant.binary as boolean, probability: asNumber(isPlant.probability) }
        : undefined,
    health:
      healthy !== undefined || issues.length
        ? { isHealthy: healthy, probability: asNumber(isHealthy.probability), issues }
        : undefined,
    identifiedAt: now.toISOString(),
  };
}

export class PlantIdProvider implements IdentificationProvider {
  readonly id = "plant-id" as const;
  readonly displayName = "Plant.id";

  constructor(
    private readonly apiKey: string,
    private readonly http: { timeoutMs: number; retries: number },
  ) {}

  async identify(image: IdentificationImage, options: ProviderRequestOptions = {}) {
    const url = new URL(ENDPOINT);
    url.searchParams.set("details", DETAILS);
    url.searchParams.set("language", "en");

    const base64 = Buffer.from(image.bytes).toString("base64");
    const body = JSON.stringify({
      images: [`data:${image.type};base64,${base64}`],
      health: "all",
      similar_images: false,
    });

    const response = await fetchWithRetry(
      url,
      () => ({
        method: "POST",
        headers: { "Api-Key": this.apiKey, "Content-Type": "application/json" },
        body,
      }),
      { ...this.http, signal: options.signal },
    );
    return normalizePlantIdResponse(await response.json());
  }
}
