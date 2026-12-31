"use client";

import { useState } from "react";
import { getPipelineStepLabel } from "@/lib/types";

interface RerunModalProps {
  stepName: string;
  laterDoneCount: number;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (prompt?: string) => Promise<void>;
}

export function RerunModal({
  stepName,
  laterDoneCount,
  isOpen,
  onClose,
  onConfirm,
}: RerunModalProps) {
  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  // These steps only use earlier results and ignore typed instructions
  const noInstructionsNote = {
    voiceover:
      "This reads your current scenes out loud again. If the words and voice settings are the same, you will get the same recording. To change the words, rerun the Creative step instead.",
    render:
      "This puts the video together again from your current images, voice and sound. To change any of those, go back to that step.",
    subtitles:
      "This adds the subtitles to your video again. To change how they look, pick a style in this step instead. To change the words, rerun the Creative step.",
  }[stepName.toLowerCase()];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(noInstructionsNote ? undefined : prompt.trim() || undefined);
      setPrompt("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rerun step.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-slate-200 p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3 className="text-base font-bold text-slate-900">
            Rerun Step: <span className="text-indigo-600">{getPipelineStepLabel(stepName)}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-lg cursor-pointer leading-none"
          >
            &times;
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Stale Warning Banner */}
        <div
          className={`mb-4 p-3 rounded-lg border text-xs ${
            laterDoneCount > 0
              ? "bg-amber-50 border-amber-300 text-amber-900"
              : "bg-slate-50 border-slate-200 text-slate-600"
          }`}
        >
          {laterDoneCount > 0 ? (
            <div className="flex items-start gap-2">
              <span className="text-amber-600 font-bold text-sm">⚠️</span>
              <div>
                <p className="font-semibold text-amber-800">Later steps will change</p>
                <p className="mt-0.5">
                  {laterDoneCount} finished {laterDoneCount === 1 ? "step" : "steps"} after this one will need to be made again.
                </p>
              </div>
            </div>
          ) : (
            <p>No other finished steps will change.</p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {noInstructionsNote ? (
            <p className="text-sm text-slate-600 leading-relaxed">{noInstructionsNote}</p>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                What should change? (optional)
              </label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Make the hook more suspenseful, or focus more on the scientific explanation..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900"
              />
              {stepName.toLowerCase() === "storyboard" && (
                <p className="mt-1.5 text-xs text-slate-500">
                  Describe visual changes only (for example: make scene 3 a close-up). To change the words, rerun the Creative step instead.
                </p>
              )}
              {stepName.toLowerCase() === "creative" && (
                <p className="mt-1.5 text-xs text-slate-500">
                  Tell the AI what to change in the story. It rewrites the narration and matching creative guidance together. Leave this empty to get a new version.
                </p>
              )}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Starting rerun..." : "Rerun"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
