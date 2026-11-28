import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppError, toAppError } from "../../../lib/errors";
import { captureFrame, getCameraSupport, startCamera, stopCamera } from "../camera";

interface Props {
  onCapture: (photo: Blob) => void;
  onUseUpload: () => void;
  /** Skip the explanation when the user already allowed the camera this session. */
  autoStart?: boolean;
}

type CameraPhase = "intro" | "starting" | "live" | "capturing" | "error";

export function CameraCapture({ onCapture, onUseUpload, autoStart = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<CameraPhase>("intro");
  const [error, setError] = useState<AppError | null>(null);

  const stop = useCallback(() => {
    stopCamera(streamRef.current, videoRef.current);
    streamRef.current = null;
  }, []);

  // Always release the camera when leaving this view.
  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    if (!videoRef.current) return;
    setError(null);
    setPhase("starting");
    try {
      streamRef.current = await startCamera(videoRef.current);
      setPhase("live");
    } catch (cause) {
      stop();
      setError(toAppError(cause));
      setPhase("error");
    }
  }, [stop]);

  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStart && !autoStarted.current) {
      autoStarted.current = true;
      void start();
    }
  }, [autoStart, start]);

  const capture = useCallback(async () => {
    if (!videoRef.current) return;
    setPhase("capturing");
    try {
      const photo = await captureFrame(videoRef.current);
      stop();
      onCapture(photo);
    } catch (cause) {
      setError(toAppError(cause));
      setPhase("live");
    }
  }, [onCapture, stop]);

  const support = getCameraSupport();
  const showVideo = phase === "starting" || phase === "live" || phase === "capturing";

  return (
    <div className="mediaGroup">
      {phase === "intro" && (
        <div className="camera-intro">
          <p>
            PlantOS will ask your browser for camera access. The live view stays on your device; only the photo you
            choose to identify is sent for analysis.
          </p>
          {support !== "supported" && (
            <p className="inline-warning" role="note">
              {support === "insecure-context"
                ? "Camera access needs HTTPS (or localhost)."
                : "This browser doesn't support in-page camera access."}{" "}
              You can still upload a photo.
            </p>
          )}
          <div className="button-group">
            <button type="button" className="discardButton" onClick={onUseUpload}>
              Upload instead
            </button>
            <button type="button" className="captureButton" onClick={() => void start()} disabled={support !== "supported"}>
              Allow camera
            </button>
          </div>
        </div>
      )}

      <div className="camera-frame" hidden={!showVideo}>
        <video ref={videoRef} autoPlay playsInline muted aria-label="Live camera preview" />
        <div className="camera-guide" aria-hidden="true" />
        {phase === "live" && <p className="camera-tip">Fill the frame with one leaf or flower</p>}
      </div>

      {phase === "starting" && (
        <p role="status" className="scan-hint">
          Starting camera… If your browser asks, choose “Allow”.
        </p>
      )}

      {phase === "error" && error && (
        <div className="inline-error" role="alert">
          <p>{error.message}</p>
          <div className="button-group">
            <button type="button" className="discardButton" onClick={onUseUpload}>
              Upload instead
            </button>
            {error.code !== "CAMERA_PERMISSION" && (
              <button type="button" className="captureButton" onClick={() => void start()}>
                Try again
              </button>
            )}
          </div>
        </div>
      )}

      {(phase === "live" || phase === "capturing") && (
        <div className="sticky-actions">
          {error && <p role="alert" className="inline-warning">{error.message}</p>}
          <button type="button" className="captureButton" onClick={() => void capture()} disabled={phase === "capturing"}>
            {phase === "capturing" ? "Capturing…" : "Take photo"}
          </button>
        </div>
      )}
    </div>
  );
}
