import { CameraPermissionError, CameraUnavailableError } from "../../lib/errors";
import { getCameraSupport, toCameraError } from "./camera";

describe("camera helpers", () => {
  const originalSecure = window.isSecureContext;
  const originalMedia = navigator.mediaDevices;

  afterEach(() => {
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: originalSecure });
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: originalMedia });
  });

  it("reports insecure, unsupported, and supported camera contexts", () => {
    Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
    expect(getCameraSupport()).toBe("insecure-context");

    Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
    expect(getCameraSupport()).toBe("unsupported");

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: jest.fn() },
    });
    expect(getCameraSupport()).toBe("supported");
  });

  it("maps getUserMedia failures to typed camera errors", () => {
    expect(toCameraError(Object.assign(new Error("denied"), { name: "NotAllowedError" }))).toBeInstanceOf(
      CameraPermissionError,
    );
    expect(toCameraError(Object.assign(new Error("missing"), { name: "NotFoundError" }))).toBeInstanceOf(
      CameraUnavailableError,
    );
    expect(toCameraError(new Error("other")).message).toMatch(/couldn't be started/);
  });
});
