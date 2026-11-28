import React from "react";
import type { PreparedImage } from "../imageValidation";

interface Props {
  image: PreparedImage;
  busy?: boolean;
}

export function ImagePreview({ image, busy }: Props) {
  const resized = image.originalWidth !== image.width;
  return (
    <figure className={busy ? "imageCanvas imageCanvas--busy" : "imageCanvas"} aria-busy={busy}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, next/image can't optimize it */}
      <img src={image.previewUrl} alt="Selected plant for identification" className="preview-image" />
      <figcaption>
        {image.width}×{image.height}px
        {resized && ` (resized from ${image.originalWidth}×${image.originalHeight})`}
      </figcaption>
    </figure>
  );
}
