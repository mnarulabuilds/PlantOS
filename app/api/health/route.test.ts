/** @jest-environment node */
import { GET } from "./route";

const ENV_KEYS = ["PLANT_ID_API_KEY", "PLANTNET_API_KEY", "PERENUAL_API_KEY"] as const;
const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

describe("GET /api/health", () => {
  beforeEach(() => {
    ENV_KEYS.forEach((key) => delete process.env[key]);
  });
  afterAll(() => {
    ENV_KEYS.forEach((key) => (saved[key] === undefined ? delete process.env[key] : (process.env[key] = saved[key])));
  });

  it("reports degraded status when no identification provider is configured", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      status: "degraded",
      providers: {
        plantId: { configured: false },
        plantNet: { configured: false },
      },
    });
  });

  it("reports ok and never returns API keys", async () => {
    process.env.PLANT_ID_API_KEY = "super-secret-plant-id";
    process.env.PERENUAL_API_KEY = "super-secret-perenual";
    const body = await (await GET()).json();
    expect(body).toMatchObject({
      status: "ok",
      providers: {
        plantId: { configured: true },
        perenual: { configured: true },
      },
    });
    expect(JSON.stringify(body)).not.toContain("super-secret");
  });
});
