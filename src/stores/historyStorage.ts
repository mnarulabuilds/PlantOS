import { create } from "zustand";
import type { StateStorage } from "zustand/middleware";

export const useStorageUnavailable = create<boolean>(() => false);

/** Never replace unread history with an empty initial state. Retry on reload. */
export function guardHistoryStorage(storage: StateStorage): StateStorage {
  let ready = false;
  const unavailable = () => {
    ready = false;
    useStorageUnavailable.setState(true);
  };
  return {
    async getItem(name) {
      ready = false;
      try {
        const value = await storage.getItem(name);
        if (value !== null) JSON.parse(value);
        ready = true;
        useStorageUnavailable.setState(false);
        return value;
      } catch {
        unavailable();
        return null;
      }
    },
    async setItem(name, value) {
      if (!ready) return;
      try {
        await storage.setItem(name, value);
      } catch {
        unavailable();
      }
    },
    async removeItem(name) {
      if (!ready) return;
      try {
        await storage.removeItem(name);
      } catch {
        unavailable();
      }
    },
  };
}
