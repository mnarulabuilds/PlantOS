import { toOnDeviceResult } from "./onDeviceClassifier";

describe("toOnDeviceResult", () => {
  it("prefers plant-like labels, ranks them, and labels the source clearly", () => {
    const result = toOnDeviceResult([
      { label: "pot, flowerpot", confidence: 0.3 },
      { label: "daisy", confidence: 0.6 },
      { label: "television", confidence: 0.9 },
    ]);
    expect(result.source).toBe("on-device");
    expect(result.sourceName).toMatch(/on-device/);
    expect(result.matches.map((match) => match.name)).toEqual(["Daisy", "Pot"]);
  });

  it("falls back to all labels when none look like plants", () => {
    const result = toOnDeviceResult([{ label: "car", confidence: 0.5 }, { label: "", confidence: 0.9 }]);
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0].name).toBe("Car");
  });
});
