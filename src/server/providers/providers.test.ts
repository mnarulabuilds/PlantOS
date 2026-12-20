/** @jest-environment node */
import { jsonResponse, plantIdFixture, plantNetFixture, pngBytes } from "../../../test/fixtures";
import { getServerConfig } from "../config";
import { normalizePerenualDetails, PerenualProvider } from "./perenual";
import { normalizePlantIdResponse, PlantIdProvider } from "./plantId";
import { normalizePlantNetResponse, PlantNetProvider } from "./plantNet";
import { getCareProvider, getIdentificationProviders, providerStatus } from "./registry";

const http = { timeoutMs: 1000, retries: 0 };
const image = { bytes: pngBytes(), type: "image/png" as const };
const now = new Date("2026-01-01T00:00:00Z");

describe("Plant.id normalization", () => {
  it("normalizes species, health, and is-plant separately", () => {
    const result = normalizePlantIdResponse(plantIdFixture, now)!;
    expect(result.source).toBe("plant-id");
    expect(result.matches[0]).toMatchObject({
      name: "Swiss cheese plant",
      scientificName: "Monstera deliciosa",
      family: "Araceae",
      confidence: 0.91,
      referenceImageUrl: "https://plant-id.example/monstera.jpg",
      edibleParts: ["fruit"],
    });
    expect(result.matches[1]).toMatchObject({ name: "Monstera adansonii", commonNames: [] });
    expect(result.isPlant).toEqual({ binary: true, probability: 0.98 });
    expect(result.health).toEqual({
      isHealthy: false,
      probability: 0.3,
      issues: [{ name: "Fungi", probability: 0.4, nonHarmful: false }],
    });
    expect(result.identifiedAt).toBe(now.toISOString());
  });

  it("returns null when there are no suggestions and tolerates junk", () => {
    expect(normalizePlantIdResponse({ result: { classification: { suggestions: [] } } })).toBeNull();
    expect(normalizePlantIdResponse(null)).toBeNull();
    expect(normalizePlantIdResponse("nope")).toBeNull();
  });

  it("drops non-https image URLs and clamps probabilities", () => {
    const result = normalizePlantIdResponse({
      result: {
        classification: {
          suggestions: [{ name: "X", probability: 3, details: { image: { value: "javascript:alert(1)" } } }],
        },
      },
    })!;
    expect(result.matches[0].confidence).toBe(1);
    expect(result.matches[0].referenceImageUrl).toBeUndefined();
    expect(result.health).toBeUndefined();
  });

  it("calls the v3 identification endpoint with the key in a header", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(jsonResponse(plantIdFixture, 201));
    const result = await new PlantIdProvider("secret", http).identify(image);
    expect(result?.matches[0].scientificName).toBe("Monstera deliciosa");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/^https:\/\/plant\.id\/api\/v3\/identification\?details=/);
    expect(String(url)).not.toContain("secret");
    expect((init?.headers as Record<string, string>)["Api-Key"]).toBe("secret");
    expect(JSON.parse(String(init?.body)).images[0]).toMatch(/^data:image\/png;base64,/);
    fetchMock.mockRestore();
  });
});

describe("Pl@ntNet normalization", () => {
  it("normalizes results and links to GBIF", () => {
    const result = normalizePlantNetResponse(plantNetFixture, now)!;
    expect(result.matches[0]).toMatchObject({
      name: "Common daisy",
      scientificName: "Bellis perennis",
      family: "Asteraceae",
      genus: "Bellis",
      confidence: 0.62,
      infoUrl: "https://www.gbif.org/species/3117424",
    });
    expect(result.health).toBeUndefined();
  });

  it("returns null for no results", () => {
    expect(normalizePlantNetResponse({ results: [] })).toBeNull();
  });

  it("treats 404 'species not found' as no match", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(jsonResponse({ message: "Species not found" }, 404));
    await expect(new PlantNetProvider("k", "all", http).identify(image)).resolves.toBeNull();
    expect(String(fetchMock.mock.calls[0][0])).toContain("/v2/identify/all");
    fetchMock.mockRestore();
  });

  it("propagates auth errors", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(jsonResponse({}, 401));
    await expect(new PlantNetProvider("k", "all", http).identify(image)).rejects.toMatchObject({ status: 401 });
    fetchMock.mockRestore();
  });
});

describe("Perenual normalization", () => {
  it("maps care fields and filters paywall placeholders", () => {
    const care = normalizePerenualDetails({
      common_name: "Rose",
      scientific_name: ["Rosa"],
      watering: "Average",
      sunlight: ["full sun", "Upgrade Plans To Premium/Supreme - https://perenual.com/subscription-api-pricing"],
      care_level: "Upgrade Plans To Premium/Supreme - https://perenual.com/subscription-api-pricing",
      hardiness: { min: "5", max: "9" },
      poisonous_to_pets: 1,
      default_image: { regular_url: "https://perenual.com/rose.jpg" },
    })!;
    expect(care).toMatchObject({
      commonName: "Rose",
      scientificName: "Rosa",
      watering: "Average",
      sunlight: ["full sun"],
      careLevel: undefined,
      hardiness: "USDA zones 5–9",
      poisonousToPets: true,
      imageUrl: "https://perenual.com/rose.jpg",
    });
    expect(normalizePerenualDetails({})).toBeNull();
  });

  it("searches then fetches details", async () => {
    const fetchMock = jest
      .spyOn(global, "fetch")
      .mockResolvedValueOnce(jsonResponse({ data: [{ id: 42 }] }))
      .mockResolvedValueOnce(jsonResponse({ common_name: "Rose", sunlight: [] }));
    await expect(new PerenualProvider("k", http).getCare("rose")).resolves.toMatchObject({ commonName: "Rose" });
    expect(String(fetchMock.mock.calls[1][0])).toContain("/species/details/42");

    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [] }));
    await expect(new PerenualProvider("k", http).getCare("zzz")).resolves.toBeNull();
    fetchMock.mockRestore();
  });
});

describe("registry", () => {
  it("builds providers in priority order from config", () => {
    const config = getServerConfig({ PLANT_ID_API_KEY: "a", PLANTNET_API_KEY: "b", PERENUAL_API_KEY: "c" } as unknown as NodeJS.ProcessEnv);
    expect(getIdentificationProviders(config).map((provider) => provider.id)).toEqual(["plant-id", "plantnet"]);
    expect(getCareProvider(config)?.id).toBe("perenual");
    expect(providerStatus(config).plantNet.configured).toBe(true);
  });

  it("returns nothing when unconfigured and clamps numeric settings", () => {
    const config = getServerConfig({ PLANT_ID_API_KEY: "  ", PROVIDER_TIMEOUT_MS: "5", PROVIDER_RETRIES: "x" } as unknown as NodeJS.ProcessEnv);
    expect(getIdentificationProviders(config)).toEqual([]);
    expect(getCareProvider(config)).toBeNull();
    expect(config.providerTimeoutMs).toBe(1000);
    expect(config.providerRetries).toBe(2);
  });
});

it.each(["3s", "2.5", "0x10", "1e3", "9007199254740992"])(
  "uses the default rate limit for malformed configuration %s",
  (value) => {
    const config = getServerConfig({ NODE_ENV: "test", CARE_RATE_LIMIT_PER_MINUTE: value });
    expect(config.careRateLimitPerMinute).toBe(30);
  },
);
