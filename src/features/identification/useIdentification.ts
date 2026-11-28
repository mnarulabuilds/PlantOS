import { useCallback, useEffect, useReducer, useRef } from "react";
import { AppError, CancelledError, toAppError } from "../../lib/errors";
import { reportError, reportEvent } from "../../lib/telemetry";
import { fetchCareInfo, identifyImage } from "./identificationClient";
import { prepareImage, releasePreparedImage, type PreparedImage } from "./imageValidation";
import { classifyOnDevice } from "./onDeviceClassifier";
import type { CareInfo, IdentificationResult } from "./types";

export type ImageOrigin = "camera" | "upload";

export type WorkflowState =
  | { status: "choosing" }
  | { status: "preparing"; origin: ImageOrigin }
  | { status: "review"; image: PreparedImage; origin: ImageOrigin }
  | { status: "identifying"; image: PreparedImage; origin: ImageOrigin }
  | {
      status: "result";
      image: PreparedImage;
      origin: ImageOrigin;
      result: IdentificationResult;
      care: CareInfo | null;
      careStatus: "idle" | "loading" | "done";
    }
  | { status: "error"; image: PreparedImage | null; origin: ImageOrigin; error: AppError };

type Action =
  | { type: "PREPARE"; origin: ImageOrigin }
  | { type: "PREPARED"; image: PreparedImage; origin: ImageOrigin }
  | { type: "IDENTIFY" }
  | { type: "RESULT"; result: IdentificationResult }
  | { type: "CARE_LOADING" }
  | { type: "CARE"; care: CareInfo | null }
  | { type: "FAIL"; error: AppError; origin?: ImageOrigin }
  | { type: "BACK_TO_REVIEW" }
  | { type: "RESET" };

function imageOf(state: WorkflowState): PreparedImage | null {
  return "image" in state ? state.image : null;
}

export function workflowReducer(state: WorkflowState, action: Action): WorkflowState {
  switch (action.type) {
    case "PREPARE":
      return { status: "preparing", origin: action.origin };
    case "PREPARED":
      return { status: "review", image: action.image, origin: action.origin };
    case "IDENTIFY":
      if (state.status !== "review" && !(state.status === "error" && state.image) && state.status !== "result") {
        return state;
      }
      return { status: "identifying", image: imageOf(state) as PreparedImage, origin: state.origin };
    case "RESULT":
      if (state.status !== "identifying") return state;
      return { ...state, status: "result", result: action.result, care: null, careStatus: "idle" };
    case "CARE_LOADING":
      return state.status === "result" ? { ...state, careStatus: "loading" } : state;
    case "CARE":
      return state.status === "result" ? { ...state, care: action.care, careStatus: "done" } : state;
    case "FAIL": {
      const origin = "origin" in state ? state.origin : action.origin ?? "upload";
      return { status: "error", image: imageOf(state), origin, error: action.error };
    }
    case "BACK_TO_REVIEW": {
      const image = imageOf(state);
      return image && "origin" in state ? { status: "review", image, origin: state.origin } : { status: "choosing" };
    }
    case "RESET":
      return { status: "choosing" };
    default:
      return state;
  }
}

/**
 * Single identification pipeline for both camera and upload input:
 * choose → prepare (validate/resize) → review → identify → result (+ care).
 * Every async step is cancellable and stale responses are ignored.
 */
export function useIdentification() {
  const [state, dispatch] = useReducer(workflowReducer, { status: "choosing" } as WorkflowState);
  const controller = useRef<AbortController | null>(null);
  const currentImage = useRef<PreparedImage | null>(null);

  const abortInFlight = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
  }, []);

  const nextSignal = useCallback(() => {
    abortInFlight();
    controller.current = new AbortController();
    return controller.current.signal;
  }, [abortInFlight]);

  // Release object URLs for images we no longer show.
  useEffect(() => {
    const image = imageOf(state);
    if (currentImage.current && currentImage.current !== image) releasePreparedImage(currentImage.current);
    currentImage.current = image;
  }, [state]);

  useEffect(
    () => () => {
      controller.current?.abort();
      releasePreparedImage(currentImage.current);
    },
    [],
  );

  const handleFailure = useCallback((error: unknown, origin?: ImageOrigin) => {
    const appError = toAppError(error);
    if (appError instanceof CancelledError) return;
    if (!["INVALID_IMAGE", "DETECTION_NOT_FOUND", "OFFLINE", "CAMERA_PERMISSION"].includes(appError.code)) {
      reportError(appError, { area: "identification" });
    }
    dispatch({ type: "FAIL", error: appError, origin });
  }, []);

  const selectImage = useCallback(
    async (file: Blob, origin: ImageOrigin) => {
      const signal = nextSignal();
      dispatch({ type: "PREPARE", origin });
      try {
        const image = await prepareImage(file, signal);
        if (signal.aborted) return releasePreparedImage(image);
        dispatch({ type: "PREPARED", image, origin });
      } catch (error) {
        if (!signal.aborted) handleFailure(error, origin);
      }
    },
    [handleFailure, nextSignal],
  );

  const loadCare = useCallback(async (result: IdentificationResult, signal: AbortSignal) => {
    const best = result.matches[0];
    if (!best || result.source === "on-device") return;
    dispatch({ type: "CARE_LOADING" });
    const care =
      (best.scientificName && (await fetchCareInfo(best.scientificName, signal))) ||
      (best.commonNames[0] ? await fetchCareInfo(best.commonNames[0], signal) : null);
    if (!signal.aborted) dispatch({ type: "CARE", care });
  }, []);

  const identify = useCallback(async () => {
    const image = currentImage.current;
    if (!image) return;
    const signal = nextSignal();
    dispatch({ type: "IDENTIFY" });
    const started = performance.now();
    try {
      const result = await identifyImage(image.blob, signal);
      if (signal.aborted) return;
      reportEvent("identification.completed", {
        source: result.source,
        durationMs: Math.round(performance.now() - started),
        topConfidence: result.matches[0]?.confidence,
      });
      dispatch({ type: "RESULT", result });
      void loadCare(result, signal);
    } catch (error) {
      if (!signal.aborted) handleFailure(error);
    }
  }, [handleFailure, loadCare, nextSignal]);

  const identifyOnDevice = useCallback(async () => {
    const image = currentImage.current;
    if (!image) return;
    const signal = nextSignal();
    dispatch({ type: "IDENTIFY" });
    try {
      const result = await classifyOnDevice(image.previewUrl);
      if (!signal.aborted) dispatch({ type: "RESULT", result });
    } catch (error) {
      if (!signal.aborted) handleFailure(error);
    }
  }, [handleFailure, nextSignal]);

  /** Cancel whatever is running and step back one stage. */
  const cancel = useCallback(() => {
    abortInFlight();
    dispatch(currentImage.current ? { type: "BACK_TO_REVIEW" } : { type: "RESET" });
  }, [abortInFlight]);

  const reset = useCallback(() => {
    abortInFlight();
    dispatch({ type: "RESET" });
  }, [abortInFlight]);

  return { state, selectImage, identify, identifyOnDevice, cancel, reset };
}
