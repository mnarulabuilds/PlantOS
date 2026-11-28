import type { IdentificationResult, SpeciesMatch } from "../features/identification/types";

export type ConfidenceLevel = "high" | "medium" | "low";

export const CONFIDENCE_THRESHOLDS = { high: 0.7, medium: 0.4 } as const;
/** Below this the provider thinks the photo probably isn't a plant. */
export const NOT_PLANT_THRESHOLD = 0.25;
/** Top two candidates closer than this are reported as ambiguous. */
export const AMBIGUITY_MARGIN = 0.1;

export function confidenceLevel(confidence: number): ConfidenceLevel {
  if (!Number.isFinite(confidence)) return "low";
  if (confidence >= CONFIDENCE_THRESHOLDS.high) return "high";
  if (confidence >= CONFIDENCE_THRESHOLDS.medium) return "medium";
  return "low";
}

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence",
};

export function formatPercent(value: number): string {
  return `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;
}

export interface ResultAssessment {
  best: SpeciesMatch | null;
  level: ConfidenceLevel;
  /** True when the leading candidates are too close to call. */
  ambiguous: boolean;
  likelyNotPlant: boolean;
  /** Short, honest summary to show above the result. */
  headline: string;
}

export function assessResult(result: IdentificationResult): ResultAssessment {
  const [best = null, second] = result.matches;
  const likelyNotPlant =
    result.isPlant !== undefined &&
    !result.isPlant.binary &&
    (result.isPlant.probability ?? 0) < NOT_PLANT_THRESHOLD;

  if (!best) {
    return {
      best: null,
      level: "low",
      ambiguous: false,
      likelyNotPlant,
      headline: "No species match was found.",
    };
  }

  const level = result.source === "on-device" ? "low" : confidenceLevel(best.confidence);
  const ambiguous = Boolean(second && best.confidence - second.confidence < AMBIGUITY_MARGIN);

  let headline: string;
  if (likelyNotPlant) headline = "This photo may not show a plant.";
  else if (result.source === "on-device") headline = `On-device guess: ${best.name}`;
  else if (level === "high" && !ambiguous) headline = `Most likely ${best.name}`;
  else if (level === "low") headline = `Possibly ${best.name}`;
  else headline = `Probably ${best.name}`;

  return { best, level, ambiguous, likelyNotPlant, headline };
}
