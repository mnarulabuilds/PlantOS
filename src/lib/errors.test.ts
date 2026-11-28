import {
  AppError,
  CancelledError,
  DetectionNotFoundError,
  errorFromResponse,
  InvalidImageError,
  ProviderUnavailableError,
  RateLimitError,
  toAppError,
} from "./errors";

describe("error hierarchy", () => {
  it("serialises to a stable API body", () => {
    expect(new ProviderUnavailableError().toJSON()).toEqual({
      error: expect.any(String),
      code: "PROVIDER_UNAVAILABLE",
      retryable: true,
    });
  });

  it("rebuilds typed errors from API responses", () => {
    expect(errorFromResponse(400, { error: "Bad", code: "INVALID_IMAGE" })).toBeInstanceOf(InvalidImageError);
    expect(errorFromResponse(404, { error: "None", code: "DETECTION_NOT_FOUND" })).toBeInstanceOf(DetectionNotFoundError);
    expect(errorFromResponse(429, {})).toBeInstanceOf(RateLimitError);
    const generic = errorFromResponse(500, null);
    expect(generic).toBeInstanceOf(AppError);
    expect(generic.retryable).toBe(true);
    expect(generic.message).toBe("Request failed (500).");
  });

  it("normalises unknown values", () => {
    expect(toAppError(new DOMException("x", "AbortError"))).toBeInstanceOf(CancelledError);
    expect(toAppError(new Error("boom")).message).toBe("boom");
    expect(toAppError("weird").message).toBe("Something went wrong.");
    const existing = new InvalidImageError("x");
    expect(toAppError(existing)).toBe(existing);
  });
});
