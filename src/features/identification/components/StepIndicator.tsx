import React from "react";

const STEPS = ["Choose photo", "Review", "Results"] as const;

export function StepIndicator({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="step-indicator" aria-label="Identification progress">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const state = step < current ? "done" : step === current ? "current" : "upcoming";
        return (
          <li key={label} className={`step step--${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="step-number" aria-hidden="true">
              {state === "done" ? "✓" : step}
            </span>
            <span className="step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
