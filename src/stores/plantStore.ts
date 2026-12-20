import { guardHistoryStorage } from "./historyStorage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";
import type { CareInfo, IdentificationResult } from "../features/identification/types";
import { indexedDbStorage } from "./indexedDbStorage";

/** Hard cap so local storage can't grow without bound. Oldest non-favorites go first. */
export const MAX_HISTORY_ITEMS = 100;
export const MAX_NOTE_LENGTH = 1_000;

export interface HistoryItem {
  id: string;
  savedAt: number;
  /** Small JPEG data URL (≈320px), never the full-size photo. */
  thumbnail: string;
  result: IdentificationResult;
  care?: CareInfo | null;
  isFavorite: boolean;
  notes: string;
}

export interface Preferences {
  /** Off by default: photos are only kept after the user chooses to save. */
  autoSave: boolean;
  showConfidencePercent: boolean;
}

interface PlantStore {
  offline: boolean;
  setOffline: (offline: boolean) => void;

  history: HistoryItem[];
  saveToHistory: (entry: Omit<HistoryItem, "id" | "savedAt" | "isFavorite" | "notes">) => string;
  removeFromHistory: (id: string) => void;
  toggleFavorite: (id: string) => void;
  setNote: (id: string, note: string) => void;
  clearHistory: () => void;

  preferences: Preferences;
  updatePreferences: (prefs: Partial<Preferences>) => void;
}

function createId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function enforceHistoryLimit(items: HistoryItem[], limit = MAX_HISTORY_ITEMS): HistoryItem[] {
  if (items.length <= limit) return items;
  const result = [...items];
  // Evict the oldest non-favorite first; fall back to the oldest overall.
  while (result.length > limit) {
    let index = -1;
    for (let i = result.length - 1; i >= 0; i -= 1) {
      if (!result[i].isFavorite) {
        index = i;
        break;
      }
    }
    result.splice(index === -1 ? result.length - 1 : index, 1);
  }
  return result;
}

/** Convert v0 history items ({ plant: PlantDetails, capturedImage }) to v2. */
export function migrateLegacyHistory(items: unknown): HistoryItem[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((raw): HistoryItem[] => {
    const item = raw as Record<string, unknown>;
    const plant = (item.plant ?? {}) as Record<string, unknown>;
    const image = typeof item.capturedImage === "string" ? item.capturedImage : "";
    if (typeof plant.label !== "string" || !image) return [];
    const source = String(plant.source ?? "").toLowerCase();
    return [
      {
        id: typeof item.id === "string" ? item.id : createId(),
        savedAt: typeof item.timestamp === "number" ? item.timestamp : Date.now(),
        thumbnail: image,
        result: {
          source: source.includes("plantnet") ? "plantnet" : source.includes("plant.id") ? "plant-id" : "on-device",
          sourceName: typeof plant.source === "string" ? plant.source : "Unknown",
          matches: [
            {
              name: plant.label,
              scientificName: typeof plant.scientificName === "string" ? plant.scientificName : undefined,
              commonNames: Array.isArray(plant.commonNames) ? (plant.commonNames as string[]) : [],
              family: typeof plant.family === "string" ? plant.family : undefined,
              genus: typeof plant.genus === "string" ? plant.genus : undefined,
              confidence: typeof plant.confidence === "number" ? plant.confidence : 0,
              description: typeof plant.description === "string" ? plant.description : undefined,
              edibleParts: [],
              propagationMethods: [],
              synonyms: [],
            },
          ],
          identifiedAt: new Date(typeof item.timestamp === "number" ? item.timestamp : Date.now()).toISOString(),
        },
        isFavorite: Boolean(item.isFavorite),
        notes: typeof item.notes === "string" ? item.notes : "",
      },
    ];
  });
}

const DEFAULT_PREFERENCES: Preferences = { autoSave: false, showConfidencePercent: true };

export const usePlantStore = create<PlantStore>()(
  persist(
    (set) => ({
      offline: false,
      setOffline: (offline) => set({ offline }),

      history: [],
      saveToHistory: (entry) => {
        const id = createId();
        set((state) => ({
          history: enforceHistoryLimit([
            { ...entry, id, savedAt: Date.now(), isFavorite: false, notes: "" },
            ...state.history,
          ]),
        }));
        return id;
      },
      removeFromHistory: (id) => set((state) => ({ history: state.history.filter((item) => item.id !== id) })),
      toggleFavorite: (id) =>
        set((state) => ({
          history: state.history.map((item) => (item.id === id ? { ...item, isFavorite: !item.isFavorite } : item)),
        })),
      setNote: (id, note) =>
        set((state) => ({
          history: state.history.map((item) =>
            item.id === id ? { ...item, notes: note.slice(0, MAX_NOTE_LENGTH) } : item,
          ),
        })),
      clearHistory: () => set({ history: [] }),

      preferences: DEFAULT_PREFERENCES,
      updatePreferences: (prefs) => set((state) => ({ preferences: { ...state.preferences, ...prefs } })),
    }),
    {
      name: "plant-store",
      version: 2,
      storage: createJSONStorage(() => guardHistoryStorage(indexedDbStorage)),
      partialize: (state) => ({ history: state.history, preferences: state.preferences }),
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) {
          const oldPrefs = (state.preferences ?? {}) as Record<string, unknown>;
          return {
            history: enforceHistoryLimit(migrateLegacyHistory(state.plantHistory)),
            preferences: {
              ...DEFAULT_PREFERENCES,
              autoSave: typeof oldPrefs.autoSave === "boolean" ? oldPrefs.autoSave : false,
            },
          };
        }
        return state as Pick<PlantStore, "history" | "preferences">;
      },
    },
  ),
);

export const useOffline = () => usePlantStore((state) => state.offline);
export const useHistory = () => usePlantStore((state) => state.history);
export const usePreferences = () => usePlantStore((state) => state.preferences);
export const useHistoryActions = () =>
  usePlantStore(
    useShallow((state) => ({
      saveToHistory: state.saveToHistory,
      removeFromHistory: state.removeFromHistory,
      toggleFavorite: state.toggleFavorite,
      setNote: state.setNote,
      clearHistory: state.clearHistory,
    })),
  );
