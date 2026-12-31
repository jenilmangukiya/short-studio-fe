"use client";

import React, { useRef } from "react";
import type { StepOut } from "@/lib/types";
import { getPipelineStepLabel } from "@/lib/types";
import { getStepStatusLabel } from "@/lib/video-page-ui";

interface StepStepperProps {
  steps: StepOut[];
  shownStepName: string;
  currentStepName: string;
  onSelectStep: (stepName: string) => void;
  onGoToCurrent: () => void;
}

/** Circle and text look for each status. Steps that have not started stay grey. */
function getStatusLook(status: string): { circle: string; text: string; icon: string | null } {
  switch (status) {
    case "done":
      return { circle: "bg-emerald-500 text-white", text: "text-slate-400", icon: "✓" };
    case "awaiting_approval":
      return { circle: "bg-indigo-600 text-white", text: "text-indigo-700", icon: null };
    case "running":
      return { circle: "bg-blue-600 text-white animate-pulse", text: "text-blue-700", icon: null };
    case "failed":
      return { circle: "bg-red-500 text-white", text: "text-red-700", icon: "!" };
    case "stale":
      return { circle: "bg-amber-400 text-amber-950", text: "text-amber-800", icon: "↻" };
    default:
      return { circle: "bg-slate-200 text-slate-600", text: "text-slate-400", icon: null };
  }
}

export function StepStepper({
  steps,
  shownStepName,
  currentStepName,
  onSelectStep,
  onGoToCurrent,
}: StepStepperProps) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Keyboard navigation for roving tabindex (WAI-ARIA tabs)
  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let targetIndex = index;

    if (e.key === "ArrowRight") {
      targetIndex = (index + 1) % steps.length;
    } else if (e.key === "ArrowLeft") {
      targetIndex = (index - 1 + steps.length) % steps.length;
    } else if (e.key === "Home") {
      targetIndex = 0;
    } else if (e.key === "End") {
      targetIndex = steps.length - 1;
    } else {
      return;
    }

    e.preventDefault();
    const targetStep = steps[targetIndex];
    if (targetStep) {
      onSelectStep(targetStep.name);
      tabRefs.current[targetIndex]?.focus();
    }
  };

  return (
    <div className="space-y-1.5">
      <div
        role="tablist"
        aria-label="Video steps"
        className="flex items-stretch gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 no-scrollbar"
      >
        {steps.map((step, idx) => {
          const isSelected = step.name === shownStepName;
          const look = getStatusLook(step.status);

          return (
            <button
              key={step.name}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              role="tab"
              id={`tab-${step.name}`}
              aria-selected={isSelected}
              aria-controls={`panel-${step.name}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelectStep(step.name)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`flex min-w-[108px] flex-1 flex-col items-center gap-1 rounded-xl px-1.5 py-2.5 text-center transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isSelected ? "bg-indigo-50 ring-1 ring-indigo-200" : "hover:bg-slate-50"
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${look.circle}`}
              >
                {look.icon ?? step.position}
              </span>
              <span className="text-xs font-semibold leading-tight text-slate-800">
                {getPipelineStepLabel(step.name)}
              </span>
              <span className={`text-[11px] leading-tight ${look.text}`}>
                {getStepStatusLabel(step.status)}
              </span>
            </button>
          );
        })}
      </div>

      {shownStepName !== currentStepName && (
        <button
          type="button"
          onClick={onGoToCurrent}
          className="px-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
        >
          ← Back to {getPipelineStepLabel(currentStepName)}
        </button>
      )}
    </div>
  );
}
