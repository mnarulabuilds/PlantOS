import { InvalidImageError, ProviderUnavailableError } from "../../lib/errors";
import type { PreparedImage } from "./imageValidation";
import type { IdentificationResult } from "./types";
import { workflowReducer, type WorkflowState } from "./useIdentification";

const image = { previewUrl: "blob:1", blob: new Blob(), width: 1, height: 1, originalWidth: 1, originalHeight: 1 } as PreparedImage;
const result: IdentificationResult = { source: "plant-id", sourceName: "Plant.id", matches: [], identifiedAt: "x" };

describe("workflowReducer", () => {
  it("walks the happy path choose → prepare → review → identify → result → care", () => {
    let state: WorkflowState = { status: "choosing" };
    state = workflowReducer(state, { type: "PREPARE", origin: "upload" });
    expect(state.status).toBe("preparing");
    state = workflowReducer(state, { type: "PREPARED", image, origin: "upload" });
    expect(state.status).toBe("review");
    expect("image" in state && state.image).toBe(image);
    state = workflowReducer(state, { type: "IDENTIFY" });
    expect(state.status).toBe("identifying");
    state = workflowReducer(state, { type: "RESULT", result });
    expect(state.status).toBe("result");
    expect(state.status === "result" && state.careStatus).toBe("idle");
    state = workflowReducer(state, { type: "CARE_LOADING" });
    expect(state.status === "result" && state.careStatus).toBe("loading");
    state = workflowReducer(state, { type: "CARE", care: null });
    expect(state.status === "result" && state.careStatus).toBe("done");
  });

  it("keeps the image on identification failure so the user can retry", () => {
    const failed = workflowReducer(
      { status: "identifying", image, origin: "camera" },
      { type: "FAIL", error: new ProviderUnavailableError() },
    );
    expect(failed.status).toBe("error");
    expect("image" in failed && failed.image).toBe(image);
    expect("origin" in failed && failed.origin).toBe("camera");
    expect(workflowReducer(failed, { type: "IDENTIFY" }).status).toBe("identifying");
  });

  it("has no image when preparation fails", () => {
    const failed = workflowReducer({ status: "preparing", origin: "upload" }, { type: "FAIL", error: new InvalidImageError("x") });
    expect(failed.status).toBe("error");
    expect("image" in failed && failed.image).toBeNull();
    expect(workflowReducer(failed, { type: "IDENTIFY" })).toBe(failed);
  });

  it("ignores late results after cancellation", () => {
    const review: WorkflowState = { status: "review", image, origin: "upload" };
    expect(workflowReducer(review, { type: "RESULT", result })).toBe(review);
  });

  it("cancel returns to review when an image exists, otherwise resets", () => {
    expect(workflowReducer({ status: "identifying", image, origin: "upload" }, { type: "BACK_TO_REVIEW" }).status).toBe("review");
    expect(workflowReducer({ status: "preparing", origin: "upload" }, { type: "BACK_TO_REVIEW" }).status).toBe("choosing");
    expect(workflowReducer({ status: "review", image, origin: "upload" }, { type: "RESET" }).status).toBe("choosing");
  });
});
