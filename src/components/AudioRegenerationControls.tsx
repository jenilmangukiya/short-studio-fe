"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, api, formatErrorMessage } from "@/lib/api";
import type {
  AudioIntention,
  AudioRegenerateRequest,
  AudioRegenerationMode,
  StepOut,
  VideoDetail,
} from "@/lib/types";
import { AUDIO_REGENERATION_MODE_INFO } from "@/lib/audio";

interface AudioRegenerationControlsProps {
  videoId: string;
  steps?: StepOut[];
  hasUnsavedIntentions?: boolean;
  draftIntentions?: AudioIntention[];
  isAudioDirectionStale?: boolean;
  isStoryboardInvalid?: boolean;
  hasValidationErrors?: boolean;
  onRegenerated?: (updatedVideo: VideoDetail, mode: AudioRegenerationMode) => void;
  onTriggerStandardRender?: () => Promise<void>;
  compact?: boolean;
}

export function AudioRegenerationControls({
  videoId,
  steps = [],
  hasUnsavedIntentions = false,
  draftIntentions,
  isAudioDirectionStale = false,
  isStoryboardInvalid = false,
  hasValidationErrors = false,
  onRegenerated,
  onTriggerStandardRender,
  compact = false,
}: AudioRegenerationControlsProps) {
  const queryClient = useQueryClient();
  const inFlightRef = useRef(false);
  const [submittingMode, setSubmittingMode] = useState<AudioRegenerationMode | null>(null);
  const [isTriggeringRender, setIsTriggeringRender] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    isConflict: boolean;
  } | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const isAnyRunning = steps.some((s) => s.status === "running");
  const imagesStep = steps.find((s) => s.name?.toLowerCase() === "images");
  const voStep = steps.find((s) => s.name?.toLowerCase() === "voiceover");
  const renderStep = steps.find((s) => s.name?.toLowerCase() === "render");

  const hasImagesDone = imagesStep ? imagesStep.status === "done" : true;
  const hasVoiceoverDone = voStep ? voStep.status === "done" : true;
  const hasRenderOutput = renderStep ? Boolean(renderStep.output) : true;
  const isBlockedByStaleOrInvalid =
    isAudioDirectionStale || isStoryboardInvalid || hasValidationErrors;

  const canRemux =
    Boolean(videoId) &&
    !isAnyRunning &&
    !isBlockedByStaleOrInvalid &&
    hasImagesDone &&
    hasVoiceoverDone &&
    hasRenderOutput &&
    submittingMode === null;

  const getDisabledReason = (): string | null => {
    if (isAnyRunning) return "Wait for the active pipeline job to finish before regenerating audio.";
    if (isAudioDirectionStale) {
      return "Storyboard audio direction is stale (audio_direction_stale). Run Regenerate AI Audio Plan before audio-only remixing/re-selection.";
    }
    if (isStoryboardInvalid || hasValidationErrors) {
      return "Fix storyboard or audio intention validation errors before regenerating audio.";
    }
    if (!hasImagesDone) return "Completed Images step is required for audio-only regeneration.";
    if (!hasVoiceoverDone) return "Completed Voiceover step is required for audio-only regeneration.";
    if (!hasRenderOutput) {
      return "An existing Render output is required before audio-only remuxing can run. Run a standard render first.";
    }
    return null;
  };

  const disabledReason = getDisabledReason();

  const handleRegenerate = async (mode: AudioRegenerationMode) => {
    if (inFlightRef.current || !canRemux) return;
    if (mode === "update_intentions" && !draftIntentions) return;

    inFlightRef.current = true;
    setSubmittingMode(mode);
    setErrorBanner(null);
    setSuccessBanner(null);

    try {
      const payload: AudioRegenerateRequest =
        mode === "update_intentions"
          ? {
              mode: "update_intentions",
              audio_intentions: draftIntentions,
              change_summary: "Updated audio intentions and regenerated soundtrack",
            }
          : mode === "re_resolve"
          ? {
              mode: "re_resolve",
              force_refresh: true,
              change_summary: "Re-selected audio assets from verified library",
            }
          : {
              mode: "remix",
              force_refresh: false,
            };

      const updatedVideo = await api.videos.regenerateAudio(videoId, payload);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["video", videoId] }),
        queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] }),
      ]);

      setSuccessBanner(
        `${AUDIO_REGENERATION_MODE_INFO[mode].label} queued (HTTP 202). Tracking background remux job...`
      );
      onRegenerated?.(updatedVideo, mode);
    } catch (err) {
      const isConflict = err instanceof ApiError && err.status === 409;
      setErrorBanner({
        message: formatErrorMessage(err),
        isConflict,
      });
    } finally {
      inFlightRef.current = false;
      setSubmittingMode(null);
    }
  };

  const handleExplicitStandardRender = async () => {
    if (!onTriggerStandardRender || isTriggeringRender || isAnyRunning) return;
    setIsTriggeringRender(true);
    setErrorBanner(null);
    try {
      await onTriggerStandardRender();
    } catch (err) {
      setErrorBanner({
        message: formatErrorMessage(err),
        isConflict: err instanceof ApiError && err.status === 409,
      });
    } finally {
      setIsTriggeringRender(false);
    }
  };

  return (
    <div
      className="rounded-xl border border-indigo-200/80 bg-indigo-50/30 p-4 space-y-3 text-xs"
      data-testid="audio-regeneration-controls"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-900">
            Lossless Audio-Only Regeneration
          </h4>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Remixes or re-selects soundtrack audio and remuxes existing video frames (<code className="font-mono">-c:v copy</code>) without re-rendering visuals. Re-selection may keep the same asset if it remains the best eligible match.
          </p>
        </div>
      </div>

      {disabledReason && (
        <div
          className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
          data-testid="audio-regen-unavailable-reason"
        >
          <span>{disabledReason}</span>
          {!hasRenderOutput &&
            hasImagesDone &&
            hasVoiceoverDone &&
            !isAnyRunning &&
            !isBlockedByStaleOrInvalid &&
            onTriggerStandardRender && (
              <button
                type="button"
                onClick={handleExplicitStandardRender}
                disabled={isTriggeringRender}
                className="shrink-0 px-3 py-1 rounded-md bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                data-testid="explicit-standard-render-btn"
              >
                {isTriggeringRender ? "Starting Render..." : "Run Standard Full Render"}
              </button>
            )}
        </div>
      )}

      {successBanner && (
        <div
          className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-900 flex items-center justify-between gap-2"
          data-testid="audio-regen-success"
        >
          <span>✓ {successBanner}</span>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-600 hover:text-emerald-800 font-bold cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      {errorBanner && (
        <div
          className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-[11px] text-rose-900 space-y-2"
          data-testid="audio-regen-error"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-rose-950">
                {errorBanner.isConflict
                  ? "Audio-Only Regeneration Unavailable (409)"
                  : "Audio Regeneration Failed"}
              </p>
              <p className="mt-0.5 text-rose-800">{errorBanner.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
            >
              &times;
            </button>
          </div>
          {errorBanner.isConflict && onTriggerStandardRender && !isAnyRunning && (
            <div className="pt-1 border-t border-rose-200/80 flex items-center justify-between gap-2">
              <span className="text-[11px] text-rose-800">
                Full visual re-render is never triggered automatically. You can start one explicitly:
              </span>
              <button
                type="button"
                onClick={handleExplicitStandardRender}
                disabled={isTriggeringRender}
                className="shrink-0 px-3 py-1 rounded-md bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                data-testid="conflict-standard-render-btn"
              >
                {isTriggeringRender ? "Starting..." : "Run Standard Full Render"}
              </button>
            </div>
          )}
        </div>
      )}

      <div className={`grid gap-2.5 ${compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 md:grid-cols-3"}`}>
        {hasUnsavedIntentions && draftIntentions && (
          <div className="rounded-lg border border-indigo-300 bg-white p-3 flex flex-col justify-between gap-2">
            <div>
              <p className="font-bold text-slate-900">
                {AUDIO_REGENERATION_MODE_INFO.update_intentions.label}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {AUDIO_REGENERATION_MODE_INFO.update_intentions.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleRegenerate("update_intentions")}
              disabled={!canRemux}
              className="w-full px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              data-testid="btn-regen-update-intentions"
            >
              {submittingMode === "update_intentions"
                ? "Queuing..."
                : AUDIO_REGENERATION_MODE_INFO.update_intentions.label}
            </button>
          </div>
        )}

        <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col justify-between gap-2">
          <div>
            <p className="font-bold text-slate-900">
              {AUDIO_REGENERATION_MODE_INFO.remix.label}
            </p>
            {!compact && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                {AUDIO_REGENERATION_MODE_INFO.remix.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleRegenerate("remix")}
            disabled={!canRemux || hasUnsavedIntentions}
            title={
              hasUnsavedIntentions
                ? "Save or discard unsaved audio intention edits before remixing."
                : undefined
            }
            className="w-full px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            data-testid="btn-regen-remix"
          >
            {submittingMode === "remix"
              ? "Queuing..."
              : AUDIO_REGENERATION_MODE_INFO.remix.label}
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col justify-between gap-2">
          <div>
            <p className="font-bold text-slate-900">
              {AUDIO_REGENERATION_MODE_INFO.re_resolve.label}
            </p>
            {!compact && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                {AUDIO_REGENERATION_MODE_INFO.re_resolve.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleRegenerate("re_resolve")}
            disabled={!canRemux || hasUnsavedIntentions}
            title={
              hasUnsavedIntentions
                ? "Save or discard unsaved audio intention edits before re-selecting assets."
                : undefined
            }
            className="w-full px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            data-testid="btn-regen-re-resolve"
          >
            {submittingMode === "re_resolve"
              ? "Queuing..."
              : AUDIO_REGENERATION_MODE_INFO.re_resolve.label}
          </button>
        </div>
      </div>
    </div>
  );
}
