import "server-only";
import type { IdentificationResult, SpeciesMatch } from "../../features/identification/types";
import { fetchWithRetry, HttpError } from "../http";
import type { IdentificationImage, IdentificationProvider, ProviderRequestOptions } from "./types";
import { asArray, asNumber, asRecord, asString, asStringArray, clamp01 } from "./json";

export function normalizePlantNetResponse(value: unknown, now = new Date()): IdentificationResult | null {
  const matches: SpeciesMatch[] = asArray(asRecord(value).results)
    .slice(0, 5)
    .map((raw) => {
      const item = asRecord(raw);
      const species = asRecord(item.species);
      const commonNames = asStringArray(species.commonNames);
      const scientificName = asString(species.scientificNameWithoutAuthor);
      const gbifId = asString(asRecord(item.gbif).id) ?? asNumber(asRecord(item.gbif).id)?.toString();
      return {
        name: commonNames[0] ?? scientificName ?? "Unknown plant",
        scientificName,
        commonNames,
        family: asString(asRecord(species.family).scientificNameWithoutAuthor),
        genus: asString(asRecord(species.genus).scientificNameWithoutAuthor),
        confidence: clamp01(asNumber(item.score)),
        infoUrl: gbifId ? `https://www.gbif.org/species/${encodeURIComponent(gbifId)}` : undefined,
        edibleParts: [],
        propagationMethods: [],
        synonyms: [],
      };
    });

  if (!matches.length) return null;
  return { source: "plantnet", sourceName: "Pl@ntNet", matches, identifiedAt: now.toISOString() };
}

export class PlantNetProvider implements IdentificationProvider {
  readonly id = "plantnet" as const;
  readonly displayName = "Pl@ntNet";

  constructor(
    private readonly apiKey: string,
    private readonly project: string,
    private readonly http: { timeoutMs: number; retries: number },
  ) {}

  async identify(image: IdentificationImage, options: ProviderRequestOptions = {}) {
    const url = new URL(`https://my-api.plantnet.org/v2/identify/${encodeURIComponent(this.project)}`);
    url.searchParams.set("api-key", this.apiKey);
    url.searchParams.set("nb-results", "5");
    url.searchParams.set("lang", "en");

    try {
      const response = await fetchWithRetry(
        url,
        () => {
          const form = new FormData();
          form.append("images", new Blob([image.bytes.slice()], { type: image.type }), "plant");
          form.append("organs", "auto");
          return { method: "POST", body: form };
        },
        { ...this.http, signal: options.signal },
      );
      return normalizePlantNetResponse(await response.json());
    } catch (error) {
      // Pl@ntNet answers 404 "Species not found" when nothing matches.
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
    }
  }
}
