/** @jest-environment node */
import { jpegBytes, jsonResponse, pngBytes, webpBytes } from "../../test/fixtures";
import { TtlCache } from "./cache";
import { fetchWithRetry, HttpError } from "./http";
import { identifyWithProviders } from "./identificationService";
import { inspectImage, sniffImageType } from "./imageInspection";
import type { IdentificationProvider } from "./providers/types";
import { RateLimiter } from "./rateLimit";
import { assertSameOrigin, clientKey } from "./requestGuards";

describe("fetchWithRetry", () => {
  const sleep = jest.fn().mockResolvedValue(undefined);
  afterEach(() => jest.restoreAllMocks());

  it("retries transient failures with backoff", async () => {
    const fetchMock = jest
      .spyOn(global, "fetch")
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    const response = await fetchWithRetry("https://x.test", () => ({}), { retries: 2, timeoutMs: 1000, sleep });
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("does not retry client errors", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue(jsonResponse({}, 400));
    await expect(fetchWithRetry("https://x.test", () => ({}), { retries: 3, timeoutMs: 1000, sleep })).rejects.toBeInstanceOf(HttpError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives up after the retry budget", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue(jsonResponse({}, 502));
    await expect(fetchWithRetry("https://x.test", () => ({}), { retries: 1, timeoutMs: 1000, sleep })).rejects.toMatchObject({ status: 502 });
  });

  it("stops immediately when the caller aborts", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = jest.spyOn(global, "fetch");
    await expect(
      fetchWithRetry("https://x.test", () => ({}), { retries: 3, timeoutMs: 1000, sleep, signal: controller.signal }),
    ).rejects.toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("inspectImage", () => {
  it.each([
    ["png", pngBytes(), "image/png"],
    ["jpeg", jpegBytes(), "image/jpeg"],
    ["webp", webpBytes(), "image/webp"],
  ])("sniffs %s and reads dimensions", (_, bytes, type) => {
    expect(sniffImageType(bytes)).toBe(type);
    expect(inspectImage(bytes, type)).toEqual({ type, width: 200, height: 150 });
  });

  it("rejects empty, unknown, mismatched, tiny, and huge images", () => {
    expect(() => inspectImage(new Uint8Array())).toThrow(/empty/);
    expect(() => inspectImage(new TextEncoder().encode("GIF89a........"))).toThrow(/JPEG, PNG, or WebP/);
    expect(() => inspectImage(pngBytes(), "image/jpeg")).toThrow(/does not match/);
    expect(() => inspectImage(pngBytes(10, 10))).toThrow(/too small/);
    expect(() => inspectImage(jpegBytes(9000, 100))).toThrow(/8000/);
    expect(() => inspectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toThrow(/dimensions could not be read/);
  });
});

describe("TtlCache", () => {
  it("expires entries and evicts least-recently-used", () => {
    let now = 0;
    const cache = new TtlCache<number>(2, 100, () => now);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    now = 200;
    expect(cache.get("a")).toBeUndefined();
    expect(cache.size).toBe(1);
  });
});

describe("RateLimiter", () => {
  it("blocks after the limit and resets after the window", () => {
    let now = 0;
    const limiter = new RateLimiter(2, 60_000, () => now);
    expect(limiter.check("ip").allowed).toBe(true);
    expect(limiter.check("ip").remaining).toBe(0);
    expect(limiter.check("ip")).toEqual({ allowed: false, remaining: 0, retryAfterSeconds: 60 });
    expect(limiter.check("other").allowed).toBe(true);
    now = 60_000;
    expect(limiter.check("ip").allowed).toBe(true);
  });
});

describe("request guards", () => {
  const request = (headers: Record<string, string>) => new Request("http://localhost/api", { method: "POST", headers });

  it("allows same-origin and origin-less requests", () => {
    expect(() => assertSameOrigin(request({ host: "localhost:3000", origin: "http://localhost:3000" }))).not.toThrow();
    expect(() => assertSameOrigin(request({ host: "localhost:3000" }))).not.toThrow();
  });

  it("blocks cross-site requests unless allow-listed", () => {
    expect(() => assertSameOrigin(request({ host: "plantos.app", origin: "https://evil.test" }))).toThrow(/Cross-origin/);
    expect(() => assertSameOrigin(request({ "sec-fetch-site": "cross-site" }))).toThrow(/Cross-site/);
    expect(() => assertSameOrigin(request({ host: "plantos.app", origin: "nonsense" }))).toThrow(/Invalid/);
    expect(() =>
      assertSameOrigin(request({ host: "plantos.app", origin: "https://preview.plantos.app" }), ["https://preview.plantos.app"]),
    ).not.toThrow();
  });

  it("ignores spoofable forwarding headers unless TRUST_PROXY is set", () => {
    expect(clientKey(request({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("direct");
    expect(clientKey(request({ "x-real-ip": "8.8.8.8", host: "plantos.local" }))).toBe("direct:plantos.local");
    expect(clientKey(request({}))).toBe("direct");
    expect(
      clientKey(
        request({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }),
        { TRUST_PROXY: "true" } as unknown as NodeJS.ProcessEnv,
      ),
    ).toBe("1.2.3.4");
    expect(
      clientKey(
        request({ "x-vercel-forwarded-for": "9.9.9.9" }),
        { VERCEL: "1" } as unknown as NodeJS.ProcessEnv,
      ),
    ).toBe("9.9.9.9");
  });
});

describe("identifyWithProviders", () => {
  const image = { bytes: pngBytes(), type: "image/png" as const };
  const result = { source: "plantnet" as const, sourceName: "Pl@ntNet", matches: [], identifiedAt: "x" };
  const provider = (id: "plant-id" | "plantnet", identify: IdentificationProvider["identify"]): IdentificationProvider => ({
    id,
    displayName: id,
    identify,
  });

  it("requires at least one provider", async () => {
    await expect(identifyWithProviders([], image)).rejects.toMatchObject({ code: "PROVIDER_NOT_CONFIGURED" });
  });

  it("falls back to the next provider on error", async () => {
    const second = jest.fn().mockResolvedValue(result);
    await expect(
      identifyWithProviders([provider("plant-id", jest.fn().mockRejectedValue(new Error("down"))), provider("plantnet", second)], image),
    ).resolves.toBe(result);
  });

  it("distinguishes 'all providers failed' from 'no match'", async () => {
    await expect(
      identifyWithProviders([provider("plant-id", jest.fn().mockRejectedValue(new Error("down")))], image),
    ).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
    await expect(
      identifyWithProviders(
        [provider("plant-id", jest.fn().mockResolvedValue(null)), provider("plantnet", jest.fn().mockRejectedValue(new Error("x")))],
        image,
      ),
    ).rejects.toMatchObject({ code: "DETECTION_NOT_FOUND" });
  });
});
