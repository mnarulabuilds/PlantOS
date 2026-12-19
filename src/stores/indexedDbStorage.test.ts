import { indexedDbStorage } from "./indexedDbStorage";

type MemoryStore = Map<string, string>;

function installMemoryIndexedDb() {
  const stores = new Map<string, MemoryStore>();

  const createStore = (): MemoryStore => {
    const data: MemoryStore = new Map();
    stores.set("zustand", data);
    return data;
  };

  const indexedDBMock = {
    open: () => {
      const request: {
        result: {
          createObjectStore: (name: string) => void;
          transaction: (name: string, mode: IDBTransactionMode) => unknown;
          close: () => void;
        };
        onupgradeneeded: ((event: { target: typeof request }) => void) | null;
        onsuccess: ((event: { target: typeof request }) => void) | null;
        onerror: (() => void) | null;
      } = {
        result: {
          createObjectStore: () => {
            if (!stores.has("zustand")) createStore();
          },
          transaction: (_name: string, mode: IDBTransactionMode) => {
            const data = stores.get("zustand") ?? createStore();
            const transaction: {
              objectStore: () => {
                get: (key: string) => IDBRequest;
                put: (value: string, key: string) => IDBRequest;
                delete: (key: string) => IDBRequest;
              };
              oncomplete: (() => void) | null;
              onerror: (() => void) | null;
              onabort: (() => void) | null;
              error: Error | null;
            } = {
              objectStore: () => ({
                get: (key: string) => makeRequest(() => data.get(key)),
                put: (value: string, key: string) =>
                  makeRequest(() => {
                    if (mode === "readonly") throw new Error("readonly");
                    data.set(key, value);
                    return key;
                  }),
                delete: (key: string) =>
                  makeRequest(() => {
                    data.delete(key);
                    return undefined;
                  }),
              }),
              oncomplete: null,
              onerror: null,
              onabort: null,
              error: null,
            };
            setTimeout(() => transaction.oncomplete?.(), 0);
            return transaction;
          },
          close: () => undefined,
        },
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      setTimeout(() => {
        if (!stores.has("zustand")) request.onupgradeneeded?.({ target: request });
        request.onsuccess?.({ target: request });
      }, 0);
      return request;
    },
  };

  Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: indexedDBMock });
}

function makeRequest<T>(operation: () => T): IDBRequest<T> {
  const request = {
    result: undefined as T,
    error: null as DOMException | null,
    onsuccess: null as ((event: Event) => void) | null,
    onerror: null as ((event: Event) => void) | null,
  };
  queueMicrotask(() => {
    try {
      request.result = operation();
      request.onsuccess?.(new Event("success"));
    } catch (error) {
      request.error = error instanceof DOMException ? error : new DOMException(String(error));
      request.onerror?.(new Event("error"));
    }
  });
  return request as unknown as IDBRequest<T>;
}

describe("indexedDbStorage", () => {
  beforeEach(() => {
    installMemoryIndexedDb();
    window.localStorage.clear();
  });

  it("persists, reads, and deletes Zustand state", async () => {
    await indexedDbStorage.setItem("plantos", '{"plants":[]}');
    await expect(indexedDbStorage.getItem("plantos")).resolves.toBe('{"plants":[]}');
    await indexedDbStorage.removeItem("plantos");
    await expect(indexedDbStorage.getItem("plantos")).resolves.toBeNull();
  });

  it("migrates legacy localStorage data on first read", async () => {
    window.localStorage.setItem("plantos", '{"legacy":true}');
    await expect(indexedDbStorage.getItem("plantos")).resolves.toBe('{"legacy":true}');
    expect(window.localStorage.getItem("plantos")).toBeNull();
    await expect(indexedDbStorage.getItem("plantos")).resolves.toBe('{"legacy":true}');
  });
});
