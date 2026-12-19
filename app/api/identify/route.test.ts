/** @jest-environment node */
import { jsonResponse, plantIdFixture, plantNetFixture, pngBytes } from "../../../test/fixtures";
import { resetRateLimiters } from "../../../src/server/rateLimit";
import { POST } from "./route";

const ENV_KEYS = ["PLANT_ID_API_KEY", "PLANTNET_API_KEY", "PROVIDER_RETRIES", "IDENTIFY_RATE_LIMIT_PER_MINUTE"] as const;
const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function upload(file?: File, headers: Record<string, string> = {}) {
  const form = new FormData();
  if (file) form.append("image", file);
  const contentLength = headers["content-length"] ?? String((file?.size ?? 0) + 256);
  return new Request("http://localhost/api/identify", {
    method: "POST",
    body: form,
    headers: { ...headers, "content-length": contentLength },
  });
}
const png = () => new File([pngBytes()], "plant.png", { type: "image/png" });

describe("POST /api/identify", () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    ENV_KEYS.forEach((key) => delete process.env[key]);
    process.env.PROVIDER_RETRIES = "0";
    resetRateLimiters();
    fetchMock = jest.spyOn(global, "fetch");
  });
  afterEach(() => fetchMock.mockRestore());
  afterAll(() => {
    ENV_KEYS.forEach((key) => (saved[key] === undefined ? delete process.env[key] : (process.env[key] = saved[key])));
  });

  it("rejects requests without an image", async () => {
    const response = await POST(upload());
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "An image file is required.", code: "INVALID_IMAGE" });
  });

  it("rejects non-multipart bodies", async () => {
    const response = await POST(
      new Request("http://localhost/api/identify", {
        method: "POST",
        body: "x",
        headers: { "content-length": "1" },
      }),
    );
    expect(response.status).toBe(400);
  });

  it("rejects unsupported formats and mismatched content", async () => {
    expect((await POST(upload(new File(["GIF89a"], "p.gif", { type: "image/gif" })))).status).toBe(415);
    const response = await POST(upload(new File(["not a png"], "p.png", { type: "image/png" })));
    expect(response.status).toBe(415);
  });

  it("reports missing provider configuration", async () => {
    const response = await POST(upload(png()));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ code: "PROVIDER_NOT_CONFIGURED" });
  });

  it("returns a normalized Plant.id result", async () => {
    process.env.PLANT_ID_API_KEY = "pid-secret-key";
    fetchMock.mockResolvedValue(jsonResponse(plantIdFixture));
    const response = await POST(upload(png()));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
    const body = await response.json();
    expect(body.source).toBe("plant-id");
    expect(body.matches[0].scientificName).toBe("Monstera deliciosa");
    expect(JSON.stringify(body)).not.toContain("pid-secret-key");
  });

  it("falls back to Pl@ntNet when Plant.id fails", async () => {
    process.env.PLANT_ID_API_KEY = "a";
    process.env.PLANTNET_API_KEY = "b";
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500)).mockResolvedValueOnce(jsonResponse(plantNetFixture));
    const response = await POST(upload(png()));
    await expect(response.json()).resolves.toMatchObject({ source: "plantnet" });
  });

  it("returns 502 when every provider fails", async () => {
    process.env.PLANT_ID_API_KEY = "a";
    fetchMock.mockResolvedValue(jsonResponse({}, 500));
    const response = await POST(upload(png()));
    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({ code: "PROVIDER_UNAVAILABLE", retryable: true });
  });

  it("blocks cross-origin requests", async () => {
    const response = await POST(upload(png(), { origin: "https://evil.test", host: "localhost" }));
    expect(response.status).toBe(403);
  });

  it("rate limits per client", async () => {
    process.env.IDENTIFY_RATE_LIMIT_PER_MINUTE = "1";
    await POST(upload(png(), { "x-forwarded-for": "9.9.9.9" }));
    const response = await POST(upload(png(), { "x-forwarded-for": "9.9.9.9" }));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeTruthy();
  });

  it("rejects uploads with missing or oversized content-length before trusting the body", async () => {
    const missing = new Request("http://localhost/api/identify", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
      body: "x",
    });
    missing.headers.delete("content-length");
    expect((await POST(missing)).status).toBe(411);

    const oversized = await POST(
      new Request("http://localhost/api/identify", {
        method: "POST",
        headers: { "content-length": String(10 * 1024 * 1024 + 128 * 1024) },
        body: "x",
      }),
    );
    expect(oversized.status).toBe(413);
  });
});
