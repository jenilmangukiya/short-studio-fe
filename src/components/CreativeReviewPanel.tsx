"use client";

import { getCreativePackage } from "@/lib/creative-ui";
import { CollapsibleJson } from "./CollapsibleJson";
import { CreativeDirectionOutputView } from "./CreativeDirectionOutputView";
import { ScriptOutputView } from "./ScriptOutputView";
import { TechnicalDetails } from "./TechnicalDetails";

interface CreativeReviewPanelProps {
  output: unknown;
  isMock?: boolean;
  isStale?: boolean;
  visualStyleSnapshot?: Record<string, unknown> | null;
  durationMode?: "auto" | "manual";
  requestedDuration?: number | null;
}

export function CreativeReviewPanel({
  output,
  isMock = false,
  isStale = false,
  visualStyleSnapshot,
  durationMode,
  requestedDuration,
}: CreativeReviewPanelProps) {
  const creativePackage = getCreativePackage(output);

  if (!creativePackage) {
    return (
      <div className="space-y-3">
        <p className="text-xs text-amber-800">
          The saved Creative package is incomplete. Its stored output is preserved for review.
        </p>
        <CollapsibleJson data={output} mock={isMock} label="Creative Output" />
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${isStale ? "opacity-60" : ""}`} data-testid="creative-review">
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          Generated story
        </h3>
        <ScriptOutputView output={creativePackage} showTechnicalDetails={false} />
      </div>

      <details className="rounded-xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">
          Creative direction and production guidance
        </summary>
        <div className="border-t border-slate-100 p-4">
          <CreativeDirectionOutputView
            output={{ creative_direction: creativePackage.creative_direction }}
            isMock={isMock}
            isStale={isStale}
            visualStyleSnapshot={visualStyleSnapshot}
            durationMode={durationMode}
            requestedDuration={requestedDuration}
          />
        </div>
      </details>

      <TechnicalDetails output={creativePackage} meta={creativePackage.meta} />
    </div>
  );
}
