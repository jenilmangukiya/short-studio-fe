"use client";

import type { ScriptStepOutput } from "@/lib/types";
import { TechnicalDetails } from "./TechnicalDetails";

interface ScriptOutputViewProps {
  output: unknown;
  showTechnicalDetails?: boolean;
}

export function ScriptOutputView({ output, showTechnicalDetails = true }: ScriptOutputViewProps) {
  if (!output || typeof output !== "object") {
    return (
      <div className="text-xs text-slate-400 italic py-2">
        No script output data available.
      </div>
    );
  }

  const typedOutput = output as ScriptStepOutput;
  // Handle standard nested { script: { ... } } or flat shape { title, hook, narration }
  // Never treat diagnostic metadata (e.g. attempts_history) as authoritative narration
  const script =
    typedOutput.script ||
    ("narration" in typedOutput || "hook" in typedOutput || "title" in typedOutput
      ? (typedOutput as Record<string, unknown>)
      : {});
  const title = typeof script.title === "string" ? script.title : "";
  const hook = typeof script.hook === "string" ? script.hook : "";
  const narration = typeof script.narration === "string" ? script.narration : "";
  const claims = Array.isArray(script.claims_to_verify) ? (script.claims_to_verify as string[]) : [];
  const warnings = Array.isArray(typedOutput.warnings) ? (typedOutput.warnings as string[]) : [];
  const meta = typedOutput.meta;

  const narrationWordCount = narration
    ? narration.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="space-y-4">
      {/* Warnings Box if non-empty */}
      {warnings.length > 0 && (
        <div className="rounded-lg bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-900">
          <div className="font-bold flex items-center gap-1.5 mb-1.5 text-amber-800">
            <span>⚠️</span> Generation Warnings ({warnings.length}):
          </div>
          <ul className="list-disc list-inside space-y-1 text-amber-800">
            {warnings.map((warning, idx) => (
              <li key={idx}>{String(warning)}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Script Main Content */}
      <div className="space-y-3.5 bg-white rounded-lg border border-slate-200 p-4">
        {/* Header */}
        <div className="pb-3 border-b border-slate-100">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Script Content
          </span>
        </div>

        {/* Title */}
        <div>
          {title && <h3 className="text-base font-bold text-slate-900">{title}</h3>}
        </div>

        {/* Hook */}
        {hook && (
          <div className="rounded-md bg-indigo-50/70 border border-indigo-100 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 block mb-1">
              Hook (Opening 3 Seconds)
            </span>
            <p className="text-sm font-medium text-indigo-950 italic">&ldquo;{hook}&rdquo;</p>
          </div>
        )}

        {/* Narration with Word Count */}
        {narration && (
          <div className="rounded-md bg-slate-50 border border-slate-200 p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Narration Script
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-200 text-slate-700">
                {narrationWordCount} words (~{Math.round(narrationWordCount / 2.5)}s speaking time)
              </span>
            </div>
            <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap font-serif">
              {narration}
            </p>
          </div>
        )}

        {/* Claims to Verify */}
        {claims.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
              Claims To Verify ({claims.length})
            </span>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {claims.map((claim, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-amber-500 font-bold">🔍</span>
                  <span>{claim}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {showTechnicalDetails && <TechnicalDetails output={output} meta={meta} />}
    </div>
  );
}
