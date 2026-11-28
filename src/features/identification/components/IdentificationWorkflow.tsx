import React, { useCallback, useEffect, useRef, useState } from "react";
import { useHistoryActions, usePreferences } from "../../../stores/plantStore";
import { reportError } from "../../../lib/telemetry";
import { createThumbnail } from "../imageValidation";
import { useIdentification, type ImageOrigin, type WorkflowState } from "../useIdentification";
import { CameraCapture } from "./CameraCapture";
import { IdentificationResultView } from "./IdentificationResultView";
import { ImagePreview } from "./ImagePreview";
import { ImageUpload } from "./ImageUpload";
import { SourcePicker } from "./SourcePicker";
import { StepIndicator } from "./StepIndicator";

interface Props {
  offline: boolean;
}

function stepOf(state: WorkflowState): 1 | 2 | 3 {
  if (state.status === "choosing" || state.status === "preparing") return 1;
  if (state.status === "review") return 2;
  if (state.status === "error") return state.image ? 3 : 1;
  return 3;
}

type SaveState = "idle" | "saving" | "saved" | "failed";

export default function IdentificationWorkflow({ offline }: Props) {
  const { state, selectImage, identify, identifyOnDevice, cancel, reset } = useIdentification();
  const [mode, setMode] = useState<ImageOrigin | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const { saveToHistory } = useHistoryActions();
  const preferences = usePreferences();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [cameraAllowed, setCameraAllowed] = useState(false);
  const step = stepOf(state);

  // Move focus to the card heading on step changes for screen-reader users.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (state.status !== "result") setSaveState("idle");
  }, [state.status]);

  const save = useCallback(async () => {
    if (state.status !== "result") return;
    setSaveState("saving");
    try {
      const thumbnail = await createThumbnail(state.image.blob);
      saveToHistory({ thumbnail, result: state.result, care: state.care });
      setSaveState("saved");
    } catch (error) {
      reportError(error, { area: "history.save" });
      setSaveState("failed");
    }
  }, [saveToHistory, state]);

  // Auto-save only when the user opted in, and only once care lookup settled.
  useEffect(() => {
    if (preferences.autoSave && state.status === "result" && state.careStatus !== "loading" && saveState === "idle") {
      void save();
    }
  }, [preferences.autoSave, save, saveState, state]);

  const startOver = useCallback(() => {
    reset();
  }, [reset]);

  return (
    <div className="uploadCanvas">
      <section className="scan-card" aria-labelledby="identification-heading">
        <h2 id="identification-heading" ref={headingRef} tabIndex={-1}>
          Identify a plant
        </h2>
        <StepIndicator current={step} />

        {state.status === "choosing" && (
          <>
            <p className="scan-hint">Upload a photo or use your camera. Close-ups of a single leaf or flower work best.</p>
            <SourcePicker selected={mode} onSelect={setMode} />
            {mode === "upload" && <ImageUpload onSelect={(file) => void selectImage(file, "upload")} />}
            {mode === "camera" && (
              <CameraCapture
                autoStart={cameraAllowed}
                onCapture={(blob) => {
                  setCameraAllowed(true);
                  void selectImage(blob, "camera");
                }}
                onUseUpload={() => setMode("upload")}
              />
            )}
          </>
        )}

        {state.status === "preparing" && (
          <div className="progress-panel" role="status">
            <span className="spinner" aria-hidden="true" />
            <p>Checking and resizing your photo…</p>
            <button type="button" className="discardButton" onClick={cancel}>
              Cancel
            </button>
          </div>
        )}

        {state.status === "review" && (
          <>
            <ImagePreview image={state.image} />
            <p className="privacy-note">
              When you continue, this photo is sent through PlantOS to a plant identification service. It isn&apos;t
              stored on our server, and it&apos;s only kept on this device if you save the result.
            </p>
            <div className="button-group sticky-actions">
              <button type="button" className="discardButton" onClick={startOver}>
                {state.origin === "camera" ? "Retake" : "Choose another"}
              </button>
              <button type="button" className="captureButton" onClick={() => void identify()} disabled={offline}>
                Identify plant
              </button>
            </div>
          </>
        )}

        {state.status === "identifying" && (
          <>
            <ImagePreview image={state.image} busy />
            <div className="progress-panel" role="status">
              <span className="spinner" aria-hidden="true" />
              <p>Identifying… this usually takes a few seconds.</p>
              <button type="button" className="discardButton" onClick={cancel}>
                Cancel
              </button>
            </div>
          </>
        )}

        {state.status === "result" && (
          <>
            <ImagePreview image={state.image} />
            <IdentificationResultView
              result={state.result}
              care={state.care}
              careStatus={state.careStatus}
              showPercent={preferences.showConfidencePercent}
            />
            <div className="button-group sticky-actions">
              <button type="button" className="discardButton" onClick={startOver}>
                Identify another
              </button>
              <button
                type="button"
                className="captureButton"
                onClick={() => void save()}
                disabled={saveState === "saving" || saveState === "saved"}
                aria-live="polite"
              >
                {saveState === "saved" ? "✓ Saved to history" : saveState === "saving" ? "Saving…" : "Save to history"}
              </button>
            </div>
            {saveState === "failed" && (
              <p role="alert" className="inline-warning">
                Couldn&apos;t save to history. Your browser storage may be full.
              </p>
            )}
          </>
        )}

        {state.status === "error" && (
          <>
            {state.image && <ImagePreview image={state.image} />}
            <div className="inline-error" role="alert">
              <p>{state.error.message}</p>
            </div>
            <div className="button-group sticky-actions">
              <button type="button" className="discardButton" onClick={startOver}>
                {state.image ? "Choose another photo" : "Try a different photo"}
              </button>
              {state.image && state.error.retryable && (
                <button type="button" className="captureButton" onClick={() => void identify()} disabled={offline}>
                  Try again
                </button>
              )}
              {state.image && ["PROVIDER_UNAVAILABLE", "PROVIDER_NOT_CONFIGURED", "OFFLINE"].includes(state.error.code) && (
                <button type="button" className="sourceButton" onClick={() => void identifyOnDevice()}>
                  Try an on-device guess
                </button>
              )}
            </div>
          </>
        )}

        {offline && (
          <p className="scan-hint" role="status">
            You&apos;re offline. Saved history is still available; identification needs a connection.
          </p>
        )}
      </section>
    </div>
  );
}
