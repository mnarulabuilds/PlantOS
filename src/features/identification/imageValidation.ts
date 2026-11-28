import { CancelledError, InvalidImageError } from "../../lib/errors";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ACCEPT_ATTRIBUTE = ACCEPTED_IMAGE_TYPES.join(",");
/** Longest edge after resizing. Providers don't benefit from more. */
export const MAX_OUTPUT_DIMENSION = 1600;
export const MIN_INPUT_DIMENSION = 64;
export const THUMBNAIL_DIMENSION = 320;

const HEIC_TYPES = new Set(["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"]);
const HEIC_EXTENSION = /\.(heic|heif)$/i;

export interface ImageCandidate {
  size: number;
  type: string;
  name?: string;
}

export function isHeic(file: ImageCandidate): boolean {
  return HEIC_TYPES.has(file.type.toLowerCase()) || Boolean(file.name && HEIC_EXTENSION.test(file.name));
}

/** Cheap checks before decoding. Throws InvalidImageError with user-facing text. */
export function validateImageFile(file: ImageCandidate): void {
  if (isHeic(file) && !ACCEPTED_IMAGE_TYPES.includes(file.type as never)) {
    throw new InvalidImageError(
      "HEIC photos aren't supported by this browser. On iPhone, set Settings › Camera › Formats to “Most Compatible”, or share the photo as JPEG.",
    );
  }
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
    throw new InvalidImageError("Choose a JPEG, PNG, or WebP image.");
  }
  if (file.size === 0) throw new InvalidImageError("The selected image is empty.");
  if (file.size > MAX_IMAGE_BYTES) throw new InvalidImageError("Choose an image smaller than 10 MB.");
}

export function validateDimensions(width: number, height: number): void {
  if (!width || !height) throw new InvalidImageError("The selected file is not a readable image.");
  if (width < MIN_INPUT_DIMENSION || height < MIN_INPUT_DIMENSION) {
    throw new InvalidImageError(
      `This image is too small (${width}×${height}). Use a photo at least ${MIN_INPUT_DIMENSION}×${MIN_INPUT_DIMENSION} pixels.`,
    );
  }
}

export function scaledSize(width: number, height: number, maxDimension: number) {
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export interface PreparedImage {
  /** JPEG ready to upload. */
  blob: Blob;
  /** Object URL for previews; call `releasePreparedImage` when done. */
  previewUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new CancelledError();
}

async function decode(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new InvalidImageError("This file couldn't be opened as an image. Try another photo.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawToJpeg(source: CanvasImageSource, width: number, height: number, quality: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new InvalidImageError("Image processing is unavailable in this browser.");
  // JPEG has no alpha; paint white under transparent PNGs instead of black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new InvalidImageError("Could not prepare this image. Try another file."))),
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Validate, decode, check dimensions, then resize/compress to a JPEG.
 * Honors `signal` between each async step so the user can cancel.
 */
export async function prepareImage(file: Blob & { name?: string }, signal?: AbortSignal): Promise<PreparedImage> {
  validateImageFile(file);
  throwIfAborted(signal);
  const image = await decode(file);
  throwIfAborted(signal);
  validateDimensions(image.naturalWidth, image.naturalHeight);

  const size = scaledSize(image.naturalWidth, image.naturalHeight, MAX_OUTPUT_DIMENSION);
  const blob = await drawToJpeg(image, size.width, size.height, 0.85);
  throwIfAborted(signal);
  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    ...size,
    originalWidth: image.naturalWidth,
    originalHeight: image.naturalHeight,
  };
}

export function releasePreparedImage(image: PreparedImage | null | undefined): void {
  if (image) URL.revokeObjectURL(image.previewUrl);
}

/** Small JPEG data URL for history, so we never persist full-size photos. */
export async function createThumbnail(blob: Blob, maxDimension = THUMBNAIL_DIMENSION): Promise<string> {
  const image = await decode(blob);
  const size = scaledSize(image.naturalWidth, image.naturalHeight, maxDimension);
  const thumbnail = await drawToJpeg(image, size.width, size.height, 0.7);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("read failed")));
    reader.onerror = () => reject(new Error("Could not create a thumbnail."));
    reader.readAsDataURL(thumbnail);
  });
}
