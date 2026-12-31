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
        "Started. The AI is updating the sound."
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
        isAudioDirectionStale ? "border-amber-300 bg-amber-50/50" : "border-slate-200 bg-slate-50"
      }`}
      data-testid="audio-plan-regenerate-controls"
    >
      <div>
        <label htmlFor={`audio-plan-prompt-${videoId}`} className="block text-sm font-semibold text-slate-900">
          Want different sound?
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id={`audio-plan-prompt-${videoId}`}
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={isSubmitting || isAnyRunning}
            placeholder="Tell the AI what to change, e.g. softer music, add thunder in scene 2"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            data-testid="audio-plan-prompt-input"
          />
          <button
            type="button"
            onClick={handleRegeneratePlan}
            disabled={!canSubmit}
            className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            data-testid="regenerate-ai-audio-plan-btn"
          >
            {isSubmitting ? "Starting..." : isRunningAudioPlan ? "Updating sound..." : "Update sound with AI"}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Your pictures and voice stay the same. The finished video and subtitles will need to be made again.
        </p>
      </div>

      {/* Survives page refresh because it reads the saved job state */}
      {isRunningAudioPlan && (
        <p
          className="rounded-lg border border-blue-300 bg-blue-50 p-3 text-xs font-medium text-blue-900"
          data-testid="active-audio-plan-regen-banner"
        >
          The AI is updating the sound.
          {pendingMeta?.prompt ? ` You asked for: "${pendingMeta.prompt}"` : ""}
        </p>
      )}

      {!hasStoryboardOutput && <p className="text-xs text-slate-500">Create the storyboard first.</p>}

      {isAnyRunning && !isRunningAudioPlan && (
        <p className="text-xs text-amber-800">Another step is running. Wait for it to finish first.</p>
      )}

      {hasUnsavedIntentions && (
        <p className="text-xs text-amber-800">Updating with AI will replace your unsaved sound changes.</p>
      )}

      <details className="text-xs text-slate-600">
        <summary className="cursor-pointer">More options</summary>
        <label className="mt-2 flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={forceRefresh}
            onChange={(e) => setForceRefresh(e.target.checked)}
            disabled={isSubmitting || isAnyRunning}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            data-testid="audio-plan-force-refresh-checkbox"
          />
          <span>Choose every sound again, even ones that did not change</span>
        </label>
      </details>

      {errorBanner && (
        <div
          className="rounded-lg bg-rose-50 border border-rose-300 p-2.5 text-xs text-rose-900"
          data-testid="audio-plan-regen-error"
        >
          <span className="font-bold block">
            {errorBanner.isConflict
              ? "This can't run right now"
              : "The sound update could not start"}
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
