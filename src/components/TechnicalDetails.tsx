import type { CreativeGenerationMeta, ScriptStepOutput } from "@/lib/types";
import { CollapsibleJson } from "./CollapsibleJson";

interface TechnicalDetailsProps {
  output: unknown;
  meta?: ScriptStepOutput["meta"] | CreativeGenerationMeta;
  isMock?: boolean;
}

/** Model, token and raw output details, closed until the user opens them. */
export function TechnicalDetails({ output, meta, isMock }: TechnicalDetailsProps) {
  return (
    <details className="rounded-xl border border-slate-200 bg-white" data-testid="technical-details">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">
        Technical details
      </summary>
      <div className="space-y-3 border-t border-slate-100 p-4">
        {meta && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <div className="font-semibold text-slate-700 mb-2 flex items-center justify-between">
              <span>Model & Generation Metadata</span>
              {meta.provider && (
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                  {meta.provider} : {meta.model || "default"}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div>
                <span className="text-slate-400 block">Latency:</span>
                <span className="font-medium text-slate-800">
                  {typeof meta.latency_seconds === "number" ? `${meta.latency_seconds.toFixed(2)}s` : "N/A"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Tokens (In / Out):</span>
                <span className="font-medium text-slate-800">
                  {meta.input_tokens ?? "N/A"} / {meta.output_tokens ?? "N/A"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Reasoning Tokens:</span>
                <span className="font-medium text-slate-800">{meta.reasoning_tokens ?? "N/A"}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Attempts:</span>
                <span className="font-medium text-slate-800">{meta.attempts ?? "N/A"}</span>
              </div>
            </div>
          </div>
        )}
        {meta && <CollapsibleJson data={meta} label="Generation Metadata" />}
        <CollapsibleJson data={output} mock={isMock} label="Raw Output" />
      </div>
    </details>
  );
}
