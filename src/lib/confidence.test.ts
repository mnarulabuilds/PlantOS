import { assessResult, confidenceLevel, formatPercent } from "./confidence";
import type { IdentificationResult, SpeciesMatch } from "../features/identification/types";

const match = (name: string, confidence: number): SpeciesMatch => ({
  name,
  confidence,
  commonNames: [],
  edibleParts: [],
  propagationMethods: [],
  synonyms: [],
});
const result = (matches: SpeciesMatch[], extra: Partial<IdentificationResult> = {}): IdentificationResult => ({
  source: "plant-id",
  sourceName: "Plant.id",
  matches,
  identifiedAt: "2026-01-01T00:00:00.000Z",
  ...extra,
});

describe("confidenceLevel", () => {
  it.each([
    [0.95, "high"],
    [0.7, "high"],
    [0.69, "medium"],
    [0.4, "medium"],
    [0.39, "low"],
    [Number.NaN, "low"],
  ])("maps %p to %s", (value, level) => {
    expect(confidenceLevel(value)).toBe(level);
  });
});

it("formats and clamps percentages", () => {
  expect(formatPercent(0.876)).toBe("88%");
  expect(formatPercent(1.4)).toBe("100%");
  expect(formatPercent(-1)).toBe("0%");
});

describe("assessResult", () => {
  it("reports a confident, unambiguous match", () => {
    const assessment = assessResult(result([match("Rose", 0.9), match("Briar", 0.05)]));
    expect(assessment).toMatchObject({ level: "high", ambiguous: false, headline: "Most likely Rose" });
  });

  it("hedges low-confidence results instead of presenting them as fact", () => {
    expect(assessResult(result([match("Fern", 0.2)])).headline).toBe("Possibly Fern");
  });

  it("flags close candidates as ambiguous", () => {
    const assessment = assessResult(result([match("A", 0.75), match("B", 0.7)]));
    expect(assessment.ambiguous).toBe(true);
    expect(assessment.headline).toBe("Probably A");
  });

  it("detects photos that are probably not plants", () => {
    const assessment = assessResult(result([match("A", 0.8)], { isPlant: { binary: false, probability: 0.1 } }));
    expect(assessment.likelyNotPlant).toBe(true);
    expect(assessment.headline).toMatch(/may not show a plant/);
  });

  it("always rates on-device guesses as low confidence", () => {
    const assessment = assessResult(result([match("Daisy", 0.99)], { source: "on-device" }));
    expect(assessment.level).toBe("low");
    expect(assessment.headline).toBe("On-device guess: Daisy");
  });

  it("handles empty results", () => {
    expect(assessResult(result([]))).toMatchObject({ best: null, headline: "No species match was found." });
  });
});
