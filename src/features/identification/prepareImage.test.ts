import { CancelledError } from "../../lib/errors";
import { createThumbnail, prepareImage, releasePreparedImage } from "./imageValidation";

// jsdom has no image decoding or canvas encoding; stub just enough of both.
let decodedSize = { width: 4000, height: 3000 };
let decodeFails = false;
const drawn: Array<{ width: number; height: number }> = [];

class FakeImage {
  src = "";
  get naturalWidth() {
    return decodedSize.width;
  }
  get naturalHeight() {
    return decodedSize.height;
  }
  decode() {
    return decodeFails ? Promise.reject(new Error("bad")) : Promise.resolve();
  }
}

beforeAll(() => {
  (global as unknown as { Image: unknown }).Image = FakeImage;
  URL.createObjectURL = jest.fn(() => "blob:fake");
  URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    const { width, height } = this;
    return {
      fillRect: jest.fn(),
      drawImage: () => drawn.push({ width, height }),
      set fillStyle(_: string) {},
    } as unknown as CanvasRenderingContext2D;
  });
  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback, type?: string) {
    callback(new Blob(["jpeg"], { type }));
  };
});

beforeEach(() => {
  decodedSize = { width: 4000, height: 3000 };
  decodeFails = false;
  drawn.length = 0;
});

const file = (type = "image/png") => new File(["x"], "plant.png", { type });

describe("prepareImage", () => {
  it("resizes large photos to a JPEG and reports both sizes", async () => {
    const prepared = await prepareImage(file());
    expect(prepared).toMatchObject({ width: 1600, height: 1200, originalWidth: 4000, originalHeight: 3000, previewUrl: "blob:fake" });
    expect(prepared.blob.type).toBe("image/jpeg");
    expect(drawn).toEqual([{ width: 1600, height: 1200 }]);
    releasePreparedImage(prepared);
    releasePreparedImage(null);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fake");
  });

  it("rejects files that can't be decoded or are too small", async () => {
    decodeFails = true;
    await expect(prepareImage(file())).rejects.toThrow(/couldn't be opened/);
    decodeFails = false;
    decodedSize = { width: 40, height: 40 };
    await expect(prepareImage(file())).rejects.toThrow(/too small/);
  });

  it("validates before decoding", async () => {
    await expect(prepareImage(file("image/gif"))).rejects.toThrow(/JPEG, PNG, or WebP/);
  });

  it("honours cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(prepareImage(file(), controller.signal)).rejects.toBeInstanceOf(CancelledError);
  });

  it("reports when canvas encoding fails", async () => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = (callback: BlobCallback) => callback(null);
    await expect(prepareImage(file())).rejects.toThrow(/Could not prepare/);
    HTMLCanvasElement.prototype.toBlob = original;
  });
});

describe("createThumbnail", () => {
  it("returns a small JPEG data URL", async () => {
    const thumbnail = await createThumbnail(new Blob(["x"], { type: "image/jpeg" }));
    expect(thumbnail).toMatch(/^data:image\/jpeg;base64,/);
    expect(drawn).toEqual([{ width: 320, height: 240 }]);
  });
});
