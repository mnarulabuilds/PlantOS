import React, { useCallback, useState } from "react";
import { ACCEPT_ATTRIBUTE } from "../imageValidation";

interface Props {
  onSelect: (file: File) => void;
  disabled?: boolean;
}

export function ImageUpload({ onSelect, disabled }: Props) {
  const [dragging, setDragging] = useState(false);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) onSelect(file);
    },
    [onSelect],
  );

  return (
    <div className="upload-options">
      <label
        className={dragging ? "image-dropzone image-dropzone--active" : "image-dropzone"}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file && !disabled) onSelect(file);
        }}
      >
        <span className="upload-icon" aria-hidden="true">＋</span>
        <span>Choose an image or drag it here</span>
        <span className="upload-help">JPEG, PNG, or WebP · up to 10 MB · at least 64×64 px</span>
        <input
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          aria-label="Choose a plant image"
          onChange={handleChange}
          disabled={disabled}
        />
      </label>

      {/* On phones this opens the native camera app, which works even when getUserMedia doesn't. */}
      <label className="native-capture">
        <span aria-hidden="true">📱</span> Take a photo with your phone camera
        <input
          type="file"
          accept="image/*"
          capture="environment"
          aria-label="Take a photo with your device camera"
          onChange={handleChange}
          disabled={disabled}
        />
      </label>
    </div>
  );
}
