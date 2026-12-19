import "server-only";
import { InvalidImageError } from "../lib/errors";

export const SERVER_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MIN_IMAGE_DIMENSION = 64;
export const MAX_IMAGE_DIMENSION = 8_000;

export type SupportedImageType = "image/jpeg" | "image/png" | "image/webp";
export const SUPPORTED_IMAGE_TYPES: readonly SupportedImageType[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export interface ImageInfo {
  type: SupportedImageType;
  width?: number;
  height?: number;
}

/** Detect the real format from magic bytes (ignores the client's MIME claim). */
export function sniffImageType(bytes: Uint8Array): SupportedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length >= 8 && png.every((byte, index) => bytes[index] === byte)) return "image/png";
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

function readPngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function readJpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    // Standalone markers without a length field.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) {
      offset += marker === 0xff ? 1 : 2;
      continue;
    }
    const length = view.getUint16(offset + 2);
    const isStartOfFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) {
      return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

function readWebpSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 30) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunk = String.fromCharCode(...bytes.subarray(12, 16));
  if (chunk === "VP8 ") {
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  }
  if (chunk === "VP8L") {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    return { width, height };
  }
  return null;
}

/**
 * Validate an uploaded image server-side: size, real format, and (when the
 * header can be parsed) pixel dimensions. Throws InvalidImageError.
 */
export function inspectImage(bytes: Uint8Array, declaredType?: string): ImageInfo {
  if (bytes.byteLength === 0) throw new InvalidImageError("The image is empty.");
  if (bytes.byteLength > SERVER_MAX_IMAGE_BYTES) {
    throw new InvalidImageError("Image must be 10 MB or smaller.", 413);
  }

  const type = sniffImageType(bytes);
  if (!type) throw new InvalidImageError("Use a JPEG, PNG, or WebP image.", 415);
  if (declaredType && declaredType !== type) {
    throw new InvalidImageError("The image format does not match its file contents.", 415);
  }

  const size =
    type === "image/png" ? readPngSize(bytes) : type === "image/jpeg" ? readJpegSize(bytes) : readWebpSize(bytes);
  if (!size) {
    throw new InvalidImageError("The image dimensions could not be read. Use a complete JPEG, PNG, or WebP photo.");
  }
  if (size.width < MIN_IMAGE_DIMENSION || size.height < MIN_IMAGE_DIMENSION) {
    throw new InvalidImageError(
      `Image is too small to identify. Use a photo at least ${MIN_IMAGE_DIMENSION}×${MIN_IMAGE_DIMENSION} pixels.`,
    );
  }
  if (size.width > MAX_IMAGE_DIMENSION || size.height > MAX_IMAGE_DIMENSION) {
    throw new InvalidImageError(`Image dimensions must be ${MAX_IMAGE_DIMENSION} pixels or less.`);
  }
  return { type, ...size };
}
