/**
 * Normalized identification domain types shared by the server (which
 * produces them) and the client (which renders them). Provider-specific
 * payloads never leave the server.
 */

export type IdentificationProviderId = "plant-id" | "plantnet";
export type ResultSource = IdentificationProviderId | "on-device";

export interface SpeciesMatch {
  /** Best display name: first common name, else scientific name. */
  name: string;
  scientificName?: string;
  commonNames: string[];
  family?: string;
  genus?: string;
  /** Provider probability in the range 0–1. */
  confidence: number;
  description?: string;
  referenceImageUrl?: string;
  infoUrl?: string;
  edibleParts: string[];
  propagationMethods: string[];
  synonyms: string[];
}

export interface HealthIssue {
  name: string;
  probability?: number;
  nonHarmful?: boolean;
}

/** Kept separate from species identification on purpose. */
export interface HealthAssessment {
  isHealthy?: boolean;
  probability?: number;
  issues: HealthIssue[];
}

export interface IdentificationResult {
  source: ResultSource;
  sourceName: string;
  /** Ranked candidate species, best first (max 5). */
  matches: SpeciesMatch[];
  isPlant?: { binary: boolean; probability?: number };
  health?: HealthAssessment;
  identifiedAt: string;
}

export interface CareInfo {
  source: "perenual";
  sourceName: string;
  commonName?: string;
  scientificName?: string;
  description?: string;
  watering?: string;
  sunlight: string[];
  maintenance?: string;
  careLevel?: string;
  hardiness?: string;
  growthRate?: string;
  cycle?: string;
  indoor?: boolean;
  droughtTolerant?: boolean;
  poisonousToPets?: boolean;
  poisonousToHumans?: boolean;
  imageUrl?: string;
}

export interface ApiErrorBody {
  error: string;
  code: string;
  retryable: boolean;
}
