import React from "react";
import type { ImageOrigin } from "../useIdentification";

interface Props {
  selected: ImageOrigin | null;
  onSelect: (origin: ImageOrigin) => void;
}

export function SourcePicker({ selected, onSelect }: Props) {
  return (
    <div className="source-options" role="group" aria-label="Choose image source">
      <button
        type="button"
        className={selected === "upload" ? "sourceButton selected" : "sourceButton"}
        aria-pressed={selected === "upload"}
        onClick={() => onSelect("upload")}
      >
        <span aria-hidden="true">🖼️</span> Upload image
      </button>
      <button
        type="button"
        className={selected === "camera" ? "sourceButton selected" : "sourceButton"}
        aria-pressed={selected === "camera"}
        onClick={() => onSelect("camera")}
      >
        <span aria-hidden="true">📷</span> Use camera
      </button>
    </div>
  );
}
