import type { StateStorage } from "zustand/middleware";

const DATABASE_NAME = "plantos-local";
const STORE_NAME = "zustand";
const DATABASE_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is unavailable in this browser."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open local storage."));
  });
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDatabase().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, mode);
        const request = operation(transaction.objectStore(STORE_NAME));
        let result: T;
        request.onsuccess = () => {
          result = request.result;
        };
        request.onerror = () =>
          reject(request.error || new Error("Could not access local storage."));
        transaction.oncomplete = () => {
          database.close();
          resolve(result);
        };
        transaction.onerror = () => {
          database.close();
          reject(transaction.error || new Error("Local storage transaction failed."));
        };
        transaction.onabort = () => {
          database.close();
          reject(transaction.error || new Error("Local storage transaction was aborted."));
        };
      }),
  );
}

async function writeItem(name: string, value: string): Promise<void> {
  await runTransaction<IDBValidKey>("readwrite", (store) =>
    store.put(value, name),
  );
}

export const indexedDbStorage: StateStorage = {
  async getItem(name) {
    if (typeof window === "undefined") return null;

    const value = await runTransaction<string | undefined>("readonly", (store) =>
      store.get(name),
    );
    if (value !== undefined) return value;

    // Migrate existing browser-local Zustand data on first read.
    const legacyValue = window.localStorage.getItem(name);
    if (legacyValue !== null) {
      await writeItem(name, legacyValue);
      window.localStorage.removeItem(name);
    }
    return legacyValue;
  },
  async setItem(name, value) {
    await writeItem(name, value);
  },
  async removeItem(name) {
    await runTransaction<undefined>("readwrite", (store) => store.delete(name));
  },
};
