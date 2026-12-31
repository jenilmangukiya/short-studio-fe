"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, api, formatErrorMessage } from "@/lib/api";
import type {
  AudioPlanRegenerateRequest,
  PendingAudioPlanRegeneration,
  StepOut,
  VideoDetail,
} from "@/lib/types";

interface AudioPlanRegenerateControlsProps {
  videoId: string;
  steps?: StepOut[];
  isAudioDirectionStale?: boolean;
  hasUnsavedIntentions?: boolean;
  onRegenerated?: (updatedVideo: VideoDetail) => void;
}

export function AudioPlanRegenerateControls({
  videoId,
  steps = [],
  isAudioDirectionStale = false,
  hasUnsavedIntentions = false,
  onRegenerated,
}: AudioPlanRegenerateControlsProps) {
  const queryClient = useQueryClient();
  const inFlightRef = useRef(false);

  const [prompt, setPrompt] = useState("");
  const [forceRefresh, setForceRefresh] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    isConflict: boolean;
  } | null>(null);
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null);

  const storyboardStep = steps.find((s) => s.name?.toLowerCase() === "storyboard");
  const isAnyRunning = steps.some((s) => s.status === "running");

  const sbOut =
    storyboardStep?.output &&
    typeof storyboardStep.output === "object" &&
    !Array.isArray(storyboardStep.output)
      ? (storyboardStep.output as Record<string, unknown>)
      : undefined;

  const pendingMeta = sbOut?._pending_audio_plan_regeneration as
    | PendingAudioPlanRegeneration
    | undefined;
  const isRunningAudioPlan = Boolean(
    storyboardStep?.status === "running" && pendingMeta
  );

  const hasStoryboardOutput = Boolean(sbOut && Object.keys(sbOut).length > 0);
  const canSubmit =
    Boolean(videoId) &&
    hasStoryboardOutput &&
    !isAnyRunning &&
    !isSubmitting;

  const handleRegeneratePlan = async () => {
    if (inFlightRef.current || !canSubmit) return;

    inFlightRef.current = true;
    setIsSubmitting(true);
    setErrorBanner(null);
    setQueuedNotice(null);

    try {
      const cleanPrompt = prompt.trim();
      const payload: AudioPlanRegenerateRequest = {
        prompt: cleanPrompt || undefined,
        force_refresh: forceRefresh,
        change_summary: cleanPrompt
          ? `UI audio plan regeneration: ${cleanPrompt.slice(0, 120)}`
          : "UI AI audio plan regeneration",
      };

      const updatedVideo = await api.videos.regenerateAudioPlan(videoId, payload);
      queryClient.setQueryData(["video", videoId], updatedVideo);
      queryClient.invalidateQueries({ queryKey: ["video", videoId] });
      queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] });

      setQueuedNotice(
        "AI audio planning queued. Script, visuals, images, and voiceover remain intact; only audio intentions and asset resolution are regenerating."
      );
      setPrompt("");
      onRegenerated?.(updatedVideo);
    } catch (err) {
      const isConflict = err instanceof ApiError && err.status === 409;
      setErrorBanner({
        message: formatErrorMessage(err),
        isConflict,
      });
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        isAudioDirectionStale
          ? "border-amber-300 bg-amber-50/50"
          : "border-violet-200 bg-violet-50/40"
      }`}
      data-testid="audio-plan-regenerate-controls"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-bold text-slate-900">
              AI Audio Plan Regeneration
            </h4>
            {isAudioDirectionStale && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                Recommended to Resolve Stale Direction
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Uses your current Characters & World audio direction, scenes, and narration to
            re-author AI audio intentions and server asset resolution{" "}
            <strong className="font-semibold text-slate-800">without</strong>{" "}
            touching scenes, visual prompts, generated images, camera motion, or
            voiceover. Invalidates only <span className="font-mono">render</span> and{" "}
            <span className="font-mono">subtitles</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRegeneratePlan}
          disabled={!canSubmit}
          className={`shrink-0 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            isAudioDirectionStale
              ? "bg-amber-600 hover:bg-amber-700 text-white"
              : "bg-violet-600 hover:bg-violet-700 text-white"
          }`}
          data-testid="regenerate-ai-audio-plan-btn"
        >
          {isSubmitting
            ? "Queueing AI Audio Plan..."
            : isRunningAudioPlan
            ? "AI Audio Planning Running..."
            : "Regenerate AI Audio Plan"}
        </button>
      </div>

      {/* Persisted Active AI Audio Planning Banner (Survives Page Refresh) */}
      {isRunningAudioPlan && (
        <div
          className="rounded-lg border border-blue-300 bg-blue-50 p-3 text-xs text-blue-900 flex items-center gap-2"
          data-testid="active-audio-plan-regen-banner"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-ping shrink-0" />
          <div>
            <p className="font-semibold">
              AI Audio Plan Regeneration in Progress
            </p>
            <p className="text-[11px] text-blue-800">
              Regenerating storyboard audio intentions and resolving eligible audio
              assets. Visuals, images, and voiceover are preserved.
              {pendingMeta?.prompt
                ? ` Guidance: "${pendingMeta.prompt}"`
                : ""}
            </p>
          </div>
        </div>
      )}

      {!hasStoryboardOutput && (
        <p className="text-[11px] text-slate-500">
          Generate the initial Storyboard first before running AI audio plan
          regeneration.
        </p>
      )}

      {isAnyRunning && !isRunningAudioPlan && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
          Another pipeline job is currently running. Wait for it to finish before
          regenerating the AI audio plan.
        </p>
      )}

      {hasUnsavedIntentions && !isAudioDirectionStale && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
          Note: Unsaved manual intention edits in the draft editor below will be
          replaced if you regenerate the AI audio plan.
        </p>
      )}

      {/* Optional Guidance & Force Refresh Toggle */}
      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="text-[11px] font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
          data-testid="toggle-audio-plan-options-btn"
        >
          {showAdvanced
            ? "▲ Hide AI planning guidance & refresh options"
            : "▼ Add optional AI guidance prompt or force refresh"}
        </button>

        {showAdvanced && (
          <div className="mt-2 rounded-lg bg-white border border-slate-200 p-3 space-y-2.5 text-xs">
            <div>
              <label
                htmlFor={`audio-plan-prompt-${videoId}`}
                className="block text-[11px] font-semibold text-slate-700 mb-1"
              >
                Optional Audio Direction Guidance Prompt
              </label>
              <input
                id={`audio-plan-prompt-${videoId}`}
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={isSubmitting || isAnyRunning}
                placeholder='e.g. "Keep music sparse and focus SFX on scene 2 impact"'
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
                data-testid="audio-plan-prompt-input"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={forceRefresh}
                onChange={(e) => setForceRefresh(e.target.checked)}
                disabled={isSubmitting || isAnyRunning}
                className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                data-testid="audio-plan-force-refresh-checkbox"
              />
              <span>
                Force fresh AI audio planning &amp; re-scoring (
                <code className="font-mono">force_refresh</code>)
              </span>
            </label>
          </div>
        )}
      </div>

      {errorBanner && (
        <div
          className="rounded-lg bg-rose-50 border border-rose-300 p-2.5 text-xs text-rose-900"
          data-testid="audio-plan-regen-error"
        >
          <span className="font-bold block">
            {errorBanner.isConflict
              ? "Audio Plan Conflict (409)"
              : "AI Audio Plan Request Failed"}
          </span>
          <span>{errorBanner.message}</span>
        </div>
      )}

      {queuedNotice && !errorBanner && !isRunningAudioPlan && (
        <div
          className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900"
          data-testid="audio-plan-regen-queued"
        >
          {queuedNotice}
        </div>
      )}
    </div>
  );
}
