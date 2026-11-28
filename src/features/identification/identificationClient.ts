import { errorFromResponse, OfflineError, ProviderUnavailableError, toAppError } from "../../lib/errors";
import type { CareInfo, IdentificationResult } from "./types";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function isIdentificationResult(value: unknown): value is IdentificationResult {
  const record = value as IdentificationResult | null;
  return Boolean(record && typeof record.source === "string" && Array.isArray(record.matches));
}

/** Upload a prepared image to the server-side identification proxy. */
export async function identifyImage(image: Blob, signal?: AbortSignal): Promise<IdentificationResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new OfflineError();

  const body = new FormData();
  body.append("image", image, "plant.jpg");

  let response: Response;
  try {
    response = await fetch("/api/identify", { method: "POST", body, signal });
  } catch (error) {
    const appError = toAppError(error);
    if (appError.code === "CANCELLED") throw appError;
    throw new ProviderUnavailableError("Couldn't reach PlantOS. Check your connection and try again.", error);
  }

  const payload = await readJson(response);
  if (!response.ok) throw errorFromResponse(response.status, payload);
  if (!isIdentificationResult(payload)) throw new ProviderUnavailableError("The server returned an unexpected response.");
  return payload;
}

const CARE_CACHE_LIMIT = 50;
const careCache = new Map<string, CareInfo | null>();

/** Optional care details. Returns null instead of throwing when unavailable. */
export async function fetchCareInfo(name: string, signal?: AbortSignal): Promise<CareInfo | null> {
  const key = name.trim().toLocaleLowerCase();
  if (!key) return null;
  if (careCache.has(key)) return careCache.get(key) ?? null;

  try {
    const response = await fetch(`/api/care?name=${encodeURIComponent(name)}`, { signal });
    if (response.status === 404) {
      remember(key, null);
      return null;
    }
    if (!response.ok) return null;
    const care = (await readJson(response)) as CareInfo | null;
    remember(key, care);
    return care;
  } catch {
    return null;
  }
}

function remember(key: string, value: CareInfo | null) {
  careCache.set(key, value);
  while (careCache.size > CARE_CACHE_LIMIT) {
    const oldest = careCache.keys().next().value;
    if (oldest === undefined) break;
    careCache.delete(oldest);
  }
}

export function clearCareCache() {
  careCache.clear();
}
