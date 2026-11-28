import "server-only";
import type { CareInfo } from "../../features/identification/types";
import { fetchWithRetry } from "../http";
import type { CareProvider, ProviderRequestOptions } from "./types";
import { asArray, asBoolean, asHttpsUrl, asRecord, asString, asStringArray } from "./json";

// Perenual returns this text instead of data for species behind its paid tier.
const UPGRADE_NOTICE = /upgrade plans|subscription-api-pricing/i;
const clean = (value: unknown) => {
  const text = asString(value);
  return text && !UPGRADE_NOTICE.test(text) ? text : undefined;
};

export function normalizePerenualDetails(value: unknown): CareInfo | null {
  const data = asRecord(value);
  if (!Object.keys(data).length) return null;
  const hardiness = asRecord(data.hardiness);
  const min = asString(hardiness.min);
  const max = asString(hardiness.max);
  const scientific = asStringArray(data.scientific_name);

  return {
    source: "perenual",
    sourceName: "Perenual",
    commonName: clean(data.common_name),
    scientificName: scientific[0],
    description: clean(data.description),
    watering: clean(data.watering),
    sunlight: asStringArray(data.sunlight).filter((item) => !UPGRADE_NOTICE.test(item)),
    maintenance: clean(data.maintenance),
    careLevel: clean(data.care_level),
    hardiness: min && max ? `USDA zones ${min}–${max}` : undefined,
    growthRate: clean(data.growth_rate),
    cycle: clean(data.cycle),
    indoor: asBoolean(data.indoor),
    droughtTolerant: asBoolean(data.drought_tolerant),
    poisonousToPets: typeof data.poisonous_to_pets === "number" ? data.poisonous_to_pets === 1 : asBoolean(data.poisonous_to_pets),
    poisonousToHumans:
      typeof data.poisonous_to_humans === "number" ? data.poisonous_to_humans === 1 : asBoolean(data.poisonous_to_humans),
    imageUrl: asHttpsUrl(asRecord(data.default_image).regular_url ?? asRecord(data.default_image).original_url),
  };
}

export class PerenualProvider implements CareProvider {
  readonly id = "perenual" as const;
  readonly displayName = "Perenual";

  constructor(
    private readonly apiKey: string,
    private readonly http: { timeoutMs: number; retries: number },
  ) {}

  async getCare(plantName: string, options: ProviderRequestOptions = {}): Promise<CareInfo | null> {
    const search = new URL("https://perenual.com/api/species-list");
    search.searchParams.set("key", this.apiKey);
    search.searchParams.set("q", plantName);
    const searchResponse = await fetchWithRetry(search, () => ({}), { ...this.http, signal: options.signal });
    const id = asRecord(asArray(asRecord(await searchResponse.json()).data)[0]).id;
    if (typeof id !== "number" && typeof id !== "string") return null;

    const detail = new URL(`https://perenual.com/api/species/details/${encodeURIComponent(String(id))}`);
    detail.searchParams.set("key", this.apiKey);
    const detailResponse = await fetchWithRetry(detail, () => ({}), { ...this.http, signal: options.signal });
    return normalizePerenualDetails(await detailResponse.json());
  }
}
