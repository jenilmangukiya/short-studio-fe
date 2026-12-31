"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ImageItem, SubtitleData, SubtitleMeta, StepStatus, SubtitleStyleId } from "@/lib/types";
import { getSubtitleSampleWords, getSubtitleStyleLabel, resolveSubtitleStyleId } from "@/lib/subtitles";
import { useSubtitleStyles } from "@/lib/useSubtitleStyles";
import { api, formatErrorMessage } from "@/lib/api";
import { formatClock } from "@/lib/voiceover-ui";
import { SubtitleStylePicker } from "./SubtitleStylePicker";
import { VideoPlayer } from "./VideoPlayer";
import { CollapsibleJson } from "./CollapsibleJson";

interface SubtitlesOutputViewProps {
  videoId: string;
  topic?: string;
  output: unknown;
  isMock?: boolean;
  isStale?: boolean;
  isImagesReady?: boolean;
  isRunning?: boolean;
  stepStatus?: StepStatus | string;
  /** Scene image shown behind the style samples. */
  previewImage?: ImageItem;
  previewStyleId?: SubtitleStyleId | null;
  onPreviewStyleChange?: (styleId: SubtitleStyleId) => void;
  onApplyStyle?: (styleId: SubtitleStyleId) => Promise<void>;
}

interface ValidatedSubtitlesOutput {
  data: SubtitleData;
  meta?: SubtitleMeta;
  warnings?: string[];
}

function parseAndValidateSubtitles(output: unknown): ValidatedSubtitlesOutput | null {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return null;
  }

  const o = output as Record<string, unknown>;

  let subtitleData: SubtitleData = { segments: [] };

  if (o.subtitles && typeof o.subtitles === "object" && !Array.isArray(o.subtitles)) {
    subtitleData = o.subtitles as SubtitleData;
  } else if (Array.isArray(o.segments)) {
    subtitleData = o as unknown as SubtitleData;
  }

  const meta =
    o.meta && typeof o.meta === "object" && !Array.isArray(o.meta)
      ? (o.meta as SubtitleMeta)
      : undefined;

  const warnings = Array.isArray(o.warnings)
    ? o.warnings.filter((w): w is string => typeof w === "string")
    : [];

  return {
    data: subtitleData,
    meta,
    warnings,
  };
}

export function SubtitlesOutputView({
  videoId,
  topic,
  output,
  isMock,
  isStale = false,
  isImagesReady = true,
  isRunning = false,
  stepStatus,
  previewImage,
  previewStyleId: propPreviewStyleId,
  onPreviewStyleChange,
  onApplyStyle,
}: SubtitlesOutputViewProps) {
  const queryClient = useQueryClient();
  const {
    data: stylesData,
    isLoading: isStylesLoading,
    isError: isStylesError,
    error: stylesError,
    refetch: refetchStyles,
  } = useSubtitleStyles();

  const parsed = parseAndValidateSubtitles(output);

  const subtitles = parsed?.data || { segments: [] };
  const meta = parsed?.meta;

  const appliedStyleId = resolveSubtitleStyleId(subtitles.style ?? meta?.style);
  const [userPreviewStyle, setUserPreviewStyle] = useState<SubtitleStyleId | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);

  const effectivePreviewStyle =
    propPreviewStyleId ??
    (userPreviewStyle && userPreviewStyle !== appliedStyleId ? userPreviewStyle : null) ??
    appliedStyleId;

  const previewDiffersFromApplied = effectivePreviewStyle !== appliedStyleId;

  const handleSelectPreviewStyle = (styleId: SubtitleStyleId) => {
    setUserPreviewStyle(styleId);
    setRegenError(null);
    onPreviewStyleChange?.(styleId);
  };

  const handleResetToApplied = () => {
    setUserPreviewStyle(null);
    setRegenError(null);
    onPreviewStyleChange?.(appliedStyleId);
  };

  const isRerunInProgress = isApplying || isRunning;

  const handleApplyStyle = async (styleId: SubtitleStyleId) => {
    if (isRerunInProgress || styleId === appliedStyleId || isImagesReady === false) return;
    setIsApplying(true);
    setRegenError(null);
    try {
      if (onApplyStyle) {
        await onApplyStyle(styleId);
      } else {
        await api.videos.rerunStep(videoId, "subtitles", undefined, styleId);
        try {
          await api.videos.next(videoId);
        } catch {
          // May already be queued/running
        }
      }
      queryClient.invalidateQueries({ queryKey: ["video", videoId] });
      queryClient.invalidateQueries({ queryKey: ["video-blob", videoId] });
      queryClient.invalidateQueries({ queryKey: ["video-subtitles", videoId] });
    } catch (err) {
      setRegenError(formatErrorMessage(err));
    } finally {
      setIsApplying(false);
    }
  };

  const getStyleDisplayName = (styleId: string): string =>
    getSubtitleStyleLabel(styleId, stylesData?.find((s) => s.id === styleId)?.name);

  const appliedStyleName = getStyleDisplayName(appliedStyleId);
  const previewStyleName = getStyleDisplayName(effectivePreviewStyle);

  const hasSegments = Boolean(parsed?.data?.segments && parsed.data.segments.length > 0);
  const isCaptionedBurned = parsed?.meta?.captioned_burned !== false;
  const isReady =
    (stepStatus === "done" ||
      stepStatus === "awaiting_approval" ||
      (!stepStatus && hasSegments)) &&
    !isRunning &&
    !isStale &&
    hasSegments &&
    isCaptionedBurned;

  if (!parsed && !isRunning) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">No subtitles yet.</p>
        <CollapsibleJson data={output} mock={isMock} defaultOpen={false} label="Technical details" />
      </div>
    );
  }

  const segments = subtitles.segments || [];
  const totalWords = subtitles.total_words ?? meta?.words_count ?? segments.reduce((sum, s) => sum + (s.words?.length || 0), 0);
  const totalDuration = subtitles.total_duration_seconds ?? meta?.duration_seconds ?? 0;
  const provider = meta?.provider || "acoustic";
  const model = meta?.model || "vosk-forced-aligner";
  const timingSource =
    meta?.timing_source ??
    subtitles.timing_source ??
    segments[0]?.timing_source ??
    (isMock ? "estimated" : undefined);
  const alignmentHash = meta?.alignment_hash ?? subtitles.alignment_hash ?? null;
  const isReused = Boolean(meta?.reused);
  const isAudioRemuxed = Boolean(meta?.audio_remuxed);

  const isApplyBlocked = isImagesReady === false;

  return (
    <div className="space-y-4">
      {!isRunning && !isStale && !isCaptionedBurned && (
        <p
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          data-testid="subtitles-stale-banner"
        >
          ⚠️ The subtitles are not in the video yet. Use Rerun Step to add them.
        </p>
      )}

      <div className="grid gap-6 rounded-2xl border border-slate-200 bg-slate-50 p-6 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <VideoPlayer
          videoId={videoId}
          topic={topic}
          className="w-full"
          showDownloadButton={true}
          isReady={isReady}
          isRendering={isRunning}
          isStale={isStale || !isCaptionedBurned}
          subtitlesVersion={alignmentHash}
          initialSubtitles={hasSegments ? subtitles : null}
          useSubtitleOverlay={true}
          previewStyleId={effectivePreviewStyle}
          appliedStyleId={appliedStyleId}
        />

        <div className="space-y-4" data-testid="subtitle-style-selector-section">
          <div>
            <h3 className="text-base font-bold text-slate-900">How should your subtitles look?</h3>
            <p className="mt-0.5 text-sm text-slate-600">Pick one to see it on your video.</p>
          </div>

          {isStylesLoading && (
            <div className="grid grid-cols-2 gap-3" data-testid="styles-loading-skeleton">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="aspect-[3/4] rounded-2xl bg-slate-200 animate-pulse" />
              ))}
            </div>
          )}

          {isStylesError && (
            <div
              className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
              data-testid="styles-error-state"
            >
              <p>Could not load the styles. {formatErrorMessage(stylesError)}</p>
              <button
                type="button"
                onClick={() => refetchStyles()}
                className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold hover:bg-rose-100 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {!isStylesLoading && !isStylesError && (!stylesData || stylesData.length === 0) && (
            <p className="text-sm text-slate-600">No styles available.</p>
          )}

          {!isStylesLoading && !isStylesError && stylesData && stylesData.length > 0 && (
            <SubtitleStylePicker
              videoId={videoId}
              styles={stylesData}
              selectedId={effectivePreviewStyle}
              appliedId={appliedStyleId}
              sampleWords={getSubtitleSampleWords(segments)}
              previewImage={previewImage}
              disabled={isRerunInProgress}
              onSelect={handleSelectPreviewStyle}
            />
          )}

          {previewDiffersFromApplied && (
            <div className="space-y-2" data-testid="preview-action-bar">
              {isApplyBlocked && (
                <p className="text-xs text-amber-900">Finish the Images step first. Then you can use this style.</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleApplyStyle(effectivePreviewStyle)}
                  disabled={isRerunInProgress || !previewDiffersFromApplied || isImagesReady === false}
                  className="flex-1 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  data-testid="apply-style-button"
                >
                  {isRerunInProgress ? "Updating your video..." : `Put ${previewStyleName} subtitles in my video`}
                </button>
                <button
                  type="button"
                  onClick={handleResetToApplied}
                  disabled={isRerunInProgress}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  data-testid="reset-style-button"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {regenError && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
              data-testid="regen-error-banner"
            >
              <p>
                <strong>The style could not be changed.</strong> {regenError}
              </p>
              <button
                type="button"
                onClick={() => setRegenError(null)}
                aria-label="Dismiss"
                className="shrink-0 font-bold text-rose-600 hover:text-rose-900 cursor-pointer"
              >
                &times;
              </button>
            </div>
          )}

          {isReady && timingSource === "estimated" && !isMock && (
            <p className="text-xs text-amber-900">⚠️ The subtitle timing is a best guess, so words may appear slightly early or late.</p>
          )}
        </div>
      </div>

      {parsed?.warnings && parsed.warnings.length > 0 && (
        <details className="rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
          <summary className="cursor-pointer px-4 py-2.5 font-semibold">
            ⚠️ {parsed.warnings.length} {parsed.warnings.length === 1 ? "warning" : "warnings"}
          </summary>
          <ul className="list-disc list-inside space-y-1 px-4 pb-3">
            {parsed.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </details>
      )}

      {segments.length > 0 && (
        <details className="rounded-xl border border-slate-200 bg-white" data-testid="subtitles-text">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">Read the subtitles</summary>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {segments.map((seg) => (
              <li key={seg.index} className="flex items-baseline gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 text-sm leading-relaxed text-slate-800">{seg.text}</span>
                <span className="shrink-0 text-xs text-slate-400">{formatClock(seg.start)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {!isRunning && (
        <details className="rounded-xl border border-slate-200 bg-white" data-testid="subtitles-technical-details">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">Technical details</summary>
          <div className="space-y-4 border-t border-slate-100 p-4 text-[11px]">
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                ["Provider and model", `${provider} / ${model}`],
                ["Style in use", appliedStyleName],
                ["Words", totalWords > 0 ? String(totalWords) : "N/A"],
                ["Scenes", String(segments.length)],
                ["Voiceover length", totalDuration > 0 ? `${totalDuration.toFixed(1)}s` : "N/A"],
                [
                  "Word timing",
                  timingSource === "forced_alignment"
                    ? "Matched to audio"
                    : timingSource === "estimated"
                    ? "Estimated"
                    : timingSource || "N/A",
                ],
                ["Timing data", isReused ? "Reused" : "Newly made"],
                ["Sound changed only", isAudioRemuxed ? "Yes" : "No"],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-slate-400">{name}</dt>
                  <dd className="font-medium text-slate-800">{value}</dd>
                </div>
              ))}
            </dl>
            {isReady && (
              <p className="text-slate-600">
                Files made: <span className="font-mono">final_video_captioned.mp4, subtitles.ass, subtitles.srt, subtitles.vtt</span>
              </p>
            )}
            {segments.length > 0 && (
              <details>
                <summary className="cursor-pointer font-semibold text-slate-700">Word timings</summary>
                <ul className="mt-2 space-y-2 font-mono text-slate-600">
                  {segments.map((seg) => (
                    <li key={seg.index}>
                      <span className="font-semibold text-slate-800">
                        Scene {seg.index} ({seg.start.toFixed(2)}s to {seg.end.toFixed(2)}s)
                      </span>{" "}
                      {seg.words?.map((w) => `${w.text} ${w.start.toFixed(2)}s`).join(", ")}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <CollapsibleJson data={output} mock={isMock} label="Raw Output" />
          </div>
        </details>
      )}
    </div>
  );
}
