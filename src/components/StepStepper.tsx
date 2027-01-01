"use client";

import React, { useRef } from "react";
import type { StepOut } from "@/lib/types";
import { getPipelineStepLabel } from "@/lib/types";
import { getStepStatusLabel } from "@/lib/video-page-ui";

interface StepStepperProps {
  steps: StepOut[];
  /** Null while something other than a step is open. */
  shownStepName: string | null;
  onSelectStep: (stepName: string) => void;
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

/** The video's steps as a compact list. Only steps that need attention say so in words. */
export function StepStepper({ steps, shownStepName, onSelectStep }: StepStepperProps) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Keyboard navigation for roving tabindex (WAI-ARIA tabs)
  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let targetIndex = index;

    if (e.key === "ArrowDown") {
      targetIndex = (index + 1) % steps.length;
    } else if (e.key === "ArrowUp") {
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
      tabRefs.current[targetIndex]?.focus({ preventScroll: true });
    }
  };

  return (
    <div role="tablist" aria-label="Video steps" aria-orientation="vertical" className="space-y-0.5">
      {steps.map((step, idx) => {
        const isSelected = step.name === shownStepName;
        const look = getStatusLook(step.status);
        const needsWords = step.status !== "done" && step.status !== "pending";

        return (
          <button
            key={step.name}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${step.name}`}
            aria-selected={isSelected}
            aria-controls={`panel-${step.name}`}
            tabIndex={isSelected || (shownStepName === null && idx === 0) ? 0 : -1}
            onClick={() => onSelectStep(step.name)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isSelected ? "bg-indigo-50" : "hover:bg-slate-50"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${look.circle}`}
            >
              {look.icon ?? idx + 1}
            </span>
            <span
              className={`min-w-0 flex-1 truncate text-sm ${
                isSelected
                  ? "font-semibold text-indigo-900"
                  : step.status === "pending"
                  ? "text-slate-500"
                  : "font-medium text-slate-800"
              }`}
            >
              {getPipelineStepLabel(step.name)}
            </span>
            <span className={needsWords ? `shrink-0 text-xs font-semibold ${look.text}` : "sr-only"}>
              {getStepStatusLabel(step.status)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
