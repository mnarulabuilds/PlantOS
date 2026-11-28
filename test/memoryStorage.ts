const store = new Map<string, string>();
export const indexedDbStorage = {
  getItem: async (name: string) => store.get(name) ?? null,
  setItem: async (name: string, value: string) => void store.set(name, value),
  removeItem: async (name: string) => void store.delete(name),
};
