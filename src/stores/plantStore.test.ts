import { enforceHistoryLimit, migrateLegacyHistory, usePlantStore, type HistoryItem } from "./plantStore";

jest.mock("./indexedDbStorage", () => jest.requireActual("../../test/memoryStorage"));

const entry = (id: string, isFavorite = false) => ({ id, isFavorite }) as HistoryItem;

describe("enforceHistoryLimit", () => {
  it("evicts the oldest non-favorites first", () => {
    const items = [entry("new"), entry("mid"), entry("old-fav", true), entry("old")];
    expect(enforceHistoryLimit(items, 2).map((item) => item.id)).toEqual(["new", "old-fav"]);
  });
  it("evicts oldest favorites once only favorites remain", () => {
    expect(enforceHistoryLimit([entry("a", true), entry("b", true)], 1).map((item) => item.id)).toEqual(["a"]);
  });
});

describe("migrateLegacyHistory", () => {
  it("converts v0 items and drops unusable ones", () => {
    const migrated = migrateLegacyHistory([
      { id: "1", plant: { label: "Rose", scientificName: "Rosa", confidence: 0.8, source: "Plant.id" }, capturedImage: "data:x", timestamp: 5, notes: "n" },
      { id: "2", plant: { label: "Broken" } },
      "junk",
    ]);
    expect(migrated).toHaveLength(1);
    expect(migrated[0]).toMatchObject({
      id: "1",
      savedAt: 5,
      thumbnail: "data:x",
      notes: "n",
      result: { source: "plant-id", matches: [{ name: "Rose", scientificName: "Rosa", confidence: 0.8 }] },
    });
    expect(migrateLegacyHistory(undefined)).toEqual([]);
  });
});

describe("store actions", () => {
  beforeEach(() => usePlantStore.setState({ history: [] }));

  it("saves, annotates, favorites, and removes", () => {
    const { saveToHistory } = usePlantStore.getState();
    const id = saveToHistory({
      thumbnail: "data:x",
      result: { source: "plantnet", sourceName: "Pl@ntNet", matches: [], identifiedAt: "x" },
    });
    usePlantStore.getState().setNote(id, "x".repeat(2000));
    usePlantStore.getState().toggleFavorite(id);
    const saved = usePlantStore.getState().history[0];
    expect(saved.notes).toHaveLength(1000);
    expect(saved.isFavorite).toBe(true);
    usePlantStore.getState().removeFromHistory(id);
    expect(usePlantStore.getState().history).toEqual([]);
  });
});
