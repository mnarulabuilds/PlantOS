import "server-only";
import type {
  CareInfo,
  IdentificationProviderId,
  IdentificationResult,
} from "../../features/identification/types";
import type { SupportedImageType } from "../imageInspection";

export interface ProviderRequestOptions {
  signal?: AbortSignal;
}

export interface IdentificationImage {
  bytes: Uint8Array;
  type: SupportedImageType;
}

/** Common contract for every species-identification provider. */
export interface IdentificationProvider {
  readonly id: IdentificationProviderId;
  readonly displayName: string;
  /** Returns a normalized result, or null when the provider found no match. */
  identify(image: IdentificationImage, options?: ProviderRequestOptions): Promise<IdentificationResult | null>;
}

/** Common contract for care-information providers. */
export interface CareProvider {
  readonly id: CareInfo["source"];
  readonly displayName: string;
  getCare(plantName: string, options?: ProviderRequestOptions): Promise<CareInfo | null>;
}
