import {
  ACCEPTED_IMAGE_TYPES,
  isHeic,
  MAX_IMAGE_BYTES,
  scaledSize,
  validateDimensions,
  validateImageFile,
} from "./imageValidation";

describe("validateImageFile", () => {
  it.each(ACCEPTED_IMAGE_TYPES)("accepts %s", (type) => {
    expect(() => validateImageFile({ type, size: 1024 })).not.toThrow();
  });

  it("rejects unsupported formats", () => {
    expect(() => validateImageFile({ type: "image/gif", size: 1024 })).toThrow("Choose a JPEG, PNG, or WebP image.");
  });

  it("gives HEIC-specific guidance by MIME type or extension", () => {
    expect(() => validateImageFile({ type: "image/heic", size: 1024 })).toThrow(/HEIC/);
    expect(() => validateImageFile({ type: "", size: 1024, name: "IMG_0001.HEIC" })).toThrow(/HEIC/);
    expect(isHeic({ type: "image/heif", size: 1 })).toBe(true);
    expect(isHeic({ type: "image/jpeg", size: 1, name: "photo.jpg" })).toBe(false);
  });

  it("rejects empty and oversized images", () => {
    expect(() => validateImageFile({ type: "image/jpeg", size: 0 })).toThrow("The selected image is empty.");
    expect(() => validateImageFile({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })).toThrow(
      "Choose an image smaller than 10 MB.",
    );
  });

  it("uses the INVALID_IMAGE code", () => {
    try {
      validateImageFile({ type: "text/plain", size: 1 });
    } catch (error) {
      expect(error).toMatchObject({ code: "INVALID_IMAGE" });
    }
  });
});

describe("validateDimensions", () => {
  it("rejects unreadable and tiny images", () => {
    expect(() => validateDimensions(0, 0)).toThrow(/not a readable image/);
    expect(() => validateDimensions(32, 400)).toThrow(/too small \(32×400\)/);
    expect(() => validateDimensions(64, 64)).not.toThrow();
  });
});

describe("scaledSize", () => {
  it("never upscales", () => {
    expect(scaledSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
  it("scales the longest edge down, preserving aspect ratio", () => {
    expect(scaledSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });
});
