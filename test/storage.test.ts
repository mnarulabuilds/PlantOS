import { guardHistoryStorage, useStorageUnavailable } from "../src/stores/historyStorage";

it("protects unread history and disables persistence after storage failures", async () => {
  const backend = { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() };
  const storage = guardHistoryStorage(backend);
  backend.getItem.mockResolvedValueOnce("broken").mockResolvedValue("{}");
  expect(await storage.getItem("p")).toBeNull();
  await storage.setItem("p", "{}");
  await storage.removeItem("p");
  expect(backend.setItem).not.toHaveBeenCalled();
  expect(backend.removeItem).not.toHaveBeenCalled();
  expect(useStorageUnavailable.getState()).toBe(true);
  expect(await storage.getItem("p")).toBe("{}");
  expect(useStorageUnavailable.getState()).toBe(false);
  backend.setItem.mockRejectedValueOnce(new Error("quota"));
  await storage.setItem("p", "{}");
  expect(useStorageUnavailable.getState()).toBe(true);
  await storage.getItem("p");
  backend.removeItem.mockRejectedValueOnce(new Error("blocked"));
  await storage.removeItem("p");
  expect(useStorageUnavailable.getState()).toBe(true);
});
