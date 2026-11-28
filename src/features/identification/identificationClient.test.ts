// jsdom has no Response; the client only uses ok/status/json().
const jsonResponse = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;
import { clearCareCache, fetchCareInfo, identifyImage } from "./identificationClient";

const ok = { source: "plant-id", sourceName: "Plant.id", matches: [], identifiedAt: "x" };

describe("identificationClient", () => {
  let fetchMock: jest.Mock;
  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    clearCareCache();
  });

  it("posts the image as multipart form data", async () => {
    fetchMock.mockResolvedValue(jsonResponse(ok));
    await expect(identifyImage(new Blob(["x"], { type: "image/jpeg" }))).resolves.toEqual(ok);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/identify");
    expect((init.body as FormData).get("image")).toBeTruthy();
  });

  it("maps API errors to typed errors", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "No match", code: "DETECTION_NOT_FOUND", retryable: false }, 404));
    await expect(identifyImage(new Blob(["x"]))).rejects.toMatchObject({ code: "DETECTION_NOT_FOUND", message: "No match" });
  });

  it("reports network failures as retryable provider errors", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(identifyImage(new Blob(["x"]))).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE", retryable: true });
  });

  it("reports aborts as cancellation", async () => {
    fetchMock.mockRejectedValue(new DOMException("aborted", "AbortError"));
    await expect(identifyImage(new Blob(["x"]))).rejects.toMatchObject({ code: "CANCELLED" });
  });

  it("refuses to call the network while offline", async () => {
    jest.spyOn(navigator, "onLine", "get").mockReturnValueOnce(false);
    await expect(identifyImage(new Blob(["x"]))).rejects.toMatchObject({ code: "OFFLINE" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed success payloads", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ nope: true }));
    await expect(identifyImage(new Blob(["x"]))).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
  });

  it("caches care lookups, including misses, and never throws", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ source: "perenual", sunlight: [] }));
    await fetchCareInfo("Rosa");
    await fetchCareInfo("rosa ");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(jsonResponse({}, 404));
    await expect(fetchCareInfo("Unknown")).resolves.toBeNull();
    await fetchCareInfo("Unknown");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockRejectedValueOnce(new Error("down"));
    await expect(fetchCareInfo("Other")).resolves.toBeNull();
    await expect(fetchCareInfo("  ")).resolves.toBeNull();
  });
});
