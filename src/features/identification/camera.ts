import { CameraPermissionError, CameraUnavailableError } from "../../lib/errors";

export type CameraSupport = "supported" | "insecure-context" | "unsupported";

export function getCameraSupport(): CameraSupport {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext) return "insecure-context";
  if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
  return "supported";
}

/** Translate getUserMedia failures into typed, user-facing errors. */
export function toCameraError(error: unknown): CameraPermissionError | CameraUnavailableError {
  const name = error instanceof Error ? error.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return new CameraPermissionError();
    case "NotFoundError":
    case "OverconstrainedError":
      return new CameraUnavailableError("No camera was found on this device. Upload a photo instead.");
    case "NotReadableError":
    case "AbortError":
      return new CameraUnavailableError(
        "The camera is in use by another app or couldn't be started. Close other apps using it and try again.",
      );
    default:
      return new CameraUnavailableError("The camera couldn't be started. Upload a photo instead.");
  }
}

export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  const support = getCameraSupport();
  if (support === "insecure-context") {
    throw new CameraUnavailableError("The camera needs a secure (HTTPS) connection. Upload a photo instead.");
  }
  if (support === "unsupported") {
    throw new CameraUnavailableError("This browser doesn't support camera access. Upload a photo instead.");
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (error) {
    throw toCameraError(error);
  }

  video.srcObject = stream;
  try {
    await video.play();
  } catch {
    // Autoplay may be deferred; the muted+playsInline element still renders frames.
  }
  return stream;
}

export function stopCamera(stream: MediaStream | null, video?: HTMLVideoElement | null): void {
  stream?.getTracks().forEach((track) => track.stop());
  if (video) video.srcObject = null;
}

/** Grab the current video frame as a JPEG blob at full sensor resolution. */
export function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    return Promise.reject(new CameraUnavailableError("The camera isn't ready yet. Wait a moment and try again."));
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.reject(new CameraUnavailableError("Image capture is unavailable in this browser."));
  context.drawImage(video, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new CameraUnavailableError("The photo couldn't be captured."))),
      "image/jpeg",
      0.92,
    );
  });
}
