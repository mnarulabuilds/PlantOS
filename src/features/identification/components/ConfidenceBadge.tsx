import React from "react";
import { CONFIDENCE_LABELS, confidenceLevel, formatPercent, type ConfidenceLevel } from "../../../lib/confidence";

interface Props {
  confidence: number;
  /** Override, e.g. on-device guesses are always "low". */
  level?: ConfidenceLevel;
  showPercent?: boolean;
}

export function ConfidenceBadge({ confidence, level, showPercent = true }: Props) {
  const resolved = level ?? confidenceLevel(confidence);
  return (
    <span className={`confidence-badge confidence-badge--${resolved}`}>
      {CONFIDENCE_LABELS[resolved]}
      {showPercent && <span className="confidence-percent"> · {formatPercent(confidence)}</span>}
    </span>
  );
}
