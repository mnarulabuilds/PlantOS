/** @jest-environment node */
import { jsonResponse } from "../../../test/fixtures";
import { resetRateLimiters } from "../../../src/server/rateLimit";
import { GET } from "./route";
import { GET as healthGET } from "../health/route";

const saved = process.env.PERENUAL_API_KEY;

describe("GET /api/care", () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => {
    delete process.env.PERENUAL_API_KEY;
    process.env.PROVIDER_RETRIES = "0";
    resetRateLimiters();
    fetchMock = jest.spyOn(global, "fetch");
  });
  afterEach(() => fetchMock.mockRestore());
  afterAll(() => (saved === undefined ? delete process.env.PERENUAL_API_KEY : (process.env.PERENUAL_API_KEY = saved)));

  it("validates the name", async () => {
    expect((await GET(new Request("http://localhost/api/care"))).status).toBe(400);
    expect((await GET(new Request(`http://localhost/api/care?name=${"x".repeat(121)}`))).status).toBe(400);
  });

  it("blocks cross-origin care requests", async () => {
    const response = await GET(
      new Request("http://localhost/api/care?name=rose", {
        headers: { origin: "https://evil.test", host: "localhost" },
      }),
    );
    expect(response.status).toBe(403);
  });

  it("reports when care is not configured", async () => {
    expect((await GET(new Request("http://localhost/api/care?name=rose"))).status).toBe(503);
  });

  it("returns normalized care and caches it", async () => {
    process.env.PERENUAL_API_KEY = "k";
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ data: [{ id: 1 }] }))
      .mockResolvedValueOnce(jsonResponse({ common_name: "Basil", sunlight: ["full sun"] }));
    const first = await GET(new Request("http://localhost/api/care?name=Ocimum%20cachetest"));
    await expect(first.json()).resolves.toMatchObject({ source: "perenual", commonName: "Basil" });
    const second = await GET(new Request("http://localhost/api/care?name=ocimum%20CACHETEST"));
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns 404 for unknown plants and 502 for provider failures", async () => {
    process.env.PERENUAL_API_KEY = "k";
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [] }));
    expect((await GET(new Request("http://localhost/api/care?name=nothing-here"))).status).toBe(404);
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    expect((await GET(new Request("http://localhost/api/care?name=failing-plant"))).status).toBe(502);
  });
});

describe("GET /api/health", () => {
  it("reports provider configuration without exposing keys", async () => {
    process.env.PLANT_ID_API_KEY = "super-secret";
    const response = await healthGET();
    const body = await response.json();
    expect(body).toMatchObject({ status: "ok", providers: { plantId: { configured: true } } });
    expect(JSON.stringify(body)).not.toContain("super-secret");
    delete process.env.PLANT_ID_API_KEY;
    delete process.env.PLANTNET_API_KEY;
    await expect((await healthGET()).json()).resolves.toMatchObject({ status: "degraded" });
  });
});
