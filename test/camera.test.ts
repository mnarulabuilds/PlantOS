import { captureFrame, startCamera, stopCamera, toCameraError } from "../src/features/identification/camera";
import { loadClassifier, classifyOnDevice, ML5_SCRIPT_URL } from "../src/features/identification/onDeviceClassifier";

it("checks browser capabilities, requests video only, and releases the camera", async () => {
  const video = document.createElement("video");
  const stop = jest.fn();
  const stream = { getTracks: () => [{ stop }] };
  const getUserMedia = jest.fn().mockRejectedValueOnce(new DOMException("busy", "AbortError")).mockResolvedValue(stream);
  Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
  await expect(startCamera(video)).rejects.toThrow(/HTTPS/);
  Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
  await expect(startCamera(video)).rejects.toThrow(/support camera/);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  await expect(startCamera(video)).rejects.toThrow(/in use/);
  video.play = jest.fn().mockRejectedValue(new Error("autoplay"));
  const active = await startCamera(video);
  expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
  expect(video.srcObject).toBe(stream);
  stopCamera(active, video);
  expect(stop).toHaveBeenCalled();
  expect(video.srcObject).toBeNull();
  expect(toCameraError(null).message).toMatch(/Upload/);
});

it("captures a JPEG and reports missing frames or encoder failures", async () => {
  const video = document.createElement("video");
  await expect(captureFrame(video)).rejects.toThrow(/ready/);
  Object.defineProperties(video, { videoWidth: { value: 640 }, videoHeight: { value: 480 } });
  const context = { drawImage: jest.fn() };
  const getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValueOnce(null)
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const encoder = jest.spyOn(HTMLCanvasElement.prototype, "toBlob")
    .mockImplementationOnce((cb) => cb(null)).mockImplementation((cb) => cb(new Blob(["jpeg"])));
  try {
    await expect(captureFrame(video)).rejects.toThrow(/unavailable/);
    await expect(captureFrame(video)).rejects.toThrow(/captured/);
    expect(await captureFrame(video)).toBeInstanceOf(Blob);
    expect(context.drawImage).toHaveBeenCalledWith(video, 0, 0, 640, 480);
    expect(encoder).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.92);
  } finally {
    getContext.mockRestore();
    encoder.mockRestore();
  }
});

it("shares concurrent model loads and recovers after download failure", async () => {
  const first = loadClassifier();
  expect(loadClassifier()).toBe(first);
  const script = document.querySelector(`script[src="${ML5_SCRIPT_URL}"]`)!;
  script.dispatchEvent(new Event("error"));
  await expect(first).rejects.toThrow(/downloaded/);
  script.remove();
  const classify = jest.fn().mockResolvedValue([{ label: "fern", confidence: 0.9 }]);
  window.ml5 = { imageClassifier: () => ({ ready: Promise.resolve(), classify }) };
  HTMLImageElement.prototype.decode = jest.fn().mockResolvedValue(undefined);
  const result = await classifyOnDevice("blob:local");
  expect(result.matches[0].name).toBe("Fern");
  delete window.ml5;
});
