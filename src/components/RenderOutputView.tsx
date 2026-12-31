"use client";

import { useMemo } from "react";
import type {
  RenderData,
  RenderMeta,
  ResolvedAudioPlan,
  StepOut,
  StepStatus,
  StoryboardScene,
  VoiceoverItem,
} from "@/lib/types";
import {
  getMotionIntensityLabel,
  getMotionMovementLabel,
} from "@/lib/types";
import {
  correlateBeatsWithTelemetry,
  parseStepTimestamp,
  type BeatCorrelationResult,
} from "@/lib/storyboard";
import { getAudioOutcomeDisplay } from "@/lib/audio";
import { isAacPeakOvershoot } from "@/lib/audio-timeline";
import { getRenderSoundNote } from "@/lib/render-ui";
import { formatClock } from "@/lib/voiceover-ui";
import { VideoPlayer } from "./VideoPlayer";
import { CollapsibleJson } from "./CollapsibleJson";
import { StoryboardTimeline } from "./StoryboardTimeline";
import { RenderAudioSummary } from "./RenderAudioSummary";
import { AudioRegenerationControls } from "./AudioRegenerationControls";

interface RenderOutputViewProps {
  videoId: string;
  topic?: string;
  output: unknown;
  isMock?: boolean;
  isStale?: boolean;
  isRunning?: boolean;
  stepStatus?: StepStatus | string;
  renderStep?: { finished_at?: string | null } | StepOut | null;
  finishedAt?: string | null;
  storyboardScenes?: StoryboardScene[];
  voiceoverItems?: VoiceoverItem[];
  correlation?: BeatCorrelationResult | null;
  allSteps?: StepOut[];
  isAudioDirectionStale?: boolean;
  isStoryboardInvalid?: boolean;
  onTriggerStandardRender?: () => Promise<void>;
}

interface ValidatedRenderOutput {
  data: RenderData;
  meta?: RenderMeta;
  video_path?: string;
  duration_seconds?: number;
  warnings?: string[];
}

function parseAndValidateRender(output: unknown): ValidatedRenderOutput | null {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return null;
  }

  const o = output as Record<string, unknown>;

  let renderData: RenderData = {};

  if (o.render && typeof o.render === "object" && !Array.isArray(o.render)) {
    renderData = o.render as RenderData;
  } else {
    renderData = {
      video_path: typeof o.video_path === "string" ? o.video_path : undefined,
      duration_seconds:
        typeof o.duration_seconds === "number" ? o.duration_seconds : undefined,
    };
  }

  const meta =
    o.meta && typeof o.meta === "object" && !Array.isArray(o.meta)
      ? (o.meta as RenderMeta)
      : undefined;

  const warnings = Array.isArray(o.warnings)
    ? o.warnings.filter((w): w is string => typeof w === "string")
    : [];

  return {
    data: renderData,
    meta,
    video_path: renderData.video_path || (typeof o.video_path === "string" ? o.video_path : undefined),
    duration_seconds:
      renderData.duration_seconds ||
      (typeof o.duration_seconds === "number" ? o.duration_seconds : undefined),
    warnings,
  };
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "—";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function RenderOutputView({
  videoId,
  topic,
  output,
  isMock,
  isStale = false,
  isRunning = false,
  stepStatus,
  renderStep,
  finishedAt: propFinishedAt,
  storyboardScenes,
  voiceoverItems,
  correlation: propCorrelation,
  allSteps,
  isAudioDirectionStale = false,
  isStoryboardInvalid = false,
  onTriggerStandardRender,
}: RenderOutputViewProps) {
  const parsed = useMemo(() => parseAndValidateRender(output), [output]);
  const renderData = parsed?.data ?? null;

  const correlation = useMemo(() => {
    if (propCorrelation) return propCorrelation;
    if (!storyboardScenes || storyboardScenes.length === 0) return null;
    return correlateBeatsWithTelemetry({
      scenes: storyboardScenes,
      voiceoverItems,
      renderData,
      isRenderStale: isStale,
    });
  }, [propCorrelation, storyboardScenes, voiceoverItems, renderData, isStale]);

  const hasVideoPath = Boolean(parsed?.video_path || parsed?.data?.video_path);
  const isReady =
    (stepStatus === "done" ||
      stepStatus === "awaiting_approval" ||
      (!stepStatus && hasVideoPath)) &&
    !isRunning &&
    !isStale &&
    !isAudioDirectionStale &&
    hasVideoPath;

  const storyboardResolvedPlan = useMemo(() => {
    const sbStep = allSteps?.find((s) => s.name === "storyboard");
    const sbOut =
      sbStep?.output && typeof sbStep.output === "object" && !Array.isArray(sbStep.output)
        ? (sbStep.output as Record<string, unknown>)
        : undefined;
    const rawPlan = sbOut?.resolved_audio_plan;
    if (rawPlan && typeof rawPlan === "object" && !Array.isArray(rawPlan)) {
      return rawPlan as ResolvedAudioPlan;
    }
    return null;
  }, [allSteps]);

  const rawFinishedAt =
    renderStep?.finished_at !== undefined
      ? renderStep.finished_at
      : propFinishedAt !== undefined
      ? propFinishedAt
      : (parsed?.meta as Record<string, unknown> | undefined)?.finished_at ??
        (output && typeof output === "object"
          ? ((output as Record<string, unknown>).finished_at as string | undefined) ??
            ((output as Record<string, unknown>).render as Record<string, unknown> | undefined)?.finished_at as string | undefined
          : undefined);

  const isTimestampVerified = parseStepTimestamp(rawFinishedAt) !== null;

  if (!parsed && !isRunning) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">No video yet.</p>
        <CollapsibleJson data={output} mock={isMock} defaultOpen={false} label="Technical details" />
      </div>
    );
  }

  const render = parsed?.data || {};
  const meta = parsed?.meta;
  const resolution = render.resolution || meta?.resolution || "1080x1920";
  const fps = render.fps || meta?.fps || 30;
  const duration = render.duration_seconds || parsed?.duration_seconds || 0;
  const fileSize = render.file_size_bytes || meta?.file_size_bytes;
  const scenesCount = render.scenes_rendered || meta?.scenes_count;
  const codec = render.codec ? `${render.codec} / ${render.audio_codec || "aac"}` : "h264 / aac";

  const audioMix = render.audio_mix ?? meta?.audio_mix;
  const soundNote = isReady
    ? getRenderSoundNote(getAudioOutcomeDisplay({ audioMix, timeline: audioMix?.executed_timeline }))
    : null;
  const isTooLoud =
    isReady && isAacPeakOvershoot(render.audio_remux ?? meta?.audio_remux, audioMix).exceeded;
  const summary = [
    duration > 0 && `${formatClock(duration)} long`,
    soundNote && !soundNote.needsAttention && soundNote.text,
    "Subtitles are added in the next step",
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 flex flex-col items-center">
        <div className="mb-4 text-center">
          <h3 className="text-base font-bold text-slate-900">🎬 Your video</h3>
          {isReady && <p className="mt-0.5 text-sm text-slate-600">{summary}</p>}
        </div>

        <VideoPlayer
          videoId={videoId}
          topic={topic}
          className="w-full"
          showDownloadButton={true}
          isReady={isReady}
          isRendering={isRunning}
          isStale={isStale || isAudioDirectionStale}
          steps={allSteps}
          previewUncaptioned={true}
        />
      </div>

      {(soundNote?.needsAttention || isTooLoud) && (
        <div
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 space-y-1"
          data-testid="render-sound-problem"
        >
          {soundNote?.needsAttention && <p>⚠️ {soundNote.text}</p>}
          {isTooLoud && <p>⚠️ The sound may be too loud in places. Listen for crackling.</p>}
          <p className="text-xs text-amber-900">You can try again under “Change the sound” below.</p>
        </div>
      )}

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

      {!isRunning && allSteps && allSteps.length > 0 && (
        <details className="rounded-xl border border-slate-200 bg-white" data-testid="render-change-sound">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">Change the sound</summary>
          <div className="border-t border-slate-100 p-4">
            <AudioRegenerationControls
              videoId={videoId}
              steps={allSteps}
              isAudioDirectionStale={isAudioDirectionStale}
              isStoryboardInvalid={isStoryboardInvalid}
              onTriggerStandardRender={onTriggerStandardRender}
              compact={true}
            />
          </div>
        </details>
      )}

      {!isRunning && (
        <details className="rounded-xl border border-slate-200 bg-white" data-testid="render-technical-details">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">Technical details</summary>
          <div className="space-y-4 border-t border-slate-100 p-4">
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
              {[
                ["Status", isReady ? (isTimestampVerified ? "Ready" : "Ready (Unverified)") : "Pending Render"],
                ["Length", duration > 0 ? `${duration.toFixed(1)}s` : "N/A"],
                ["Size and frame rate", `${resolution} @ ${fps}fps`],
                ["File size", formatBytes(fileSize)],
                ["Motion scale", meta?.motion_scale !== undefined ? `${meta.motion_scale.toFixed(2)}x` : "1.00x"],
                ["Codec", codec],
                [
                  render.beats_rendered ? "Beats" : "Scenes",
                  String(render.beats_rendered || scenesCount || "N/A"),
                ],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-slate-400">{name}</dt>
                  <dd className="font-medium text-slate-800">{value}</dd>
                </div>
              ))}
            </dl>
            <RenderAudioSummary
              render={render}
              meta={meta}
              isStale={isStale || isAudioDirectionStale}
              staleReason={
                isAudioDirectionStale
                  ? "Characters & World audio direction changed; regenerate the AI audio plan and re-render or remix to see the updated soundtrack."
                  : isStale
                  ? "Render output is stale relative to current storyboard/voiceover/audio inputs."
                  : undefined
              }
              resolvedAudioPlan={storyboardResolvedPlan}
            />
            {correlation ? (
              <StoryboardTimeline
                correlation={correlation}
                totalDurationSeconds={duration > 0 ? duration : undefined}
                title="Render Execution & Beat Timeline"
              />
            ) : renderData?.animations && renderData.animations.length > 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-2 border-b border-slate-100">
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <span>🎬</span> Rendered Animations Telemetry ({renderData.animations.length})
                  </h4>
                  <span className="text-[11px] text-slate-400 italic">
                    Storyboard structure unavailable; showing renderer records directly
                  </span>
                </div>
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto text-xs">
                  {renderData.animations.map((anim, idx) => (
                    <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                      <div>
                        <span className="font-semibold text-slate-800">
                          Scene {anim.scene_index}
                          {anim.beat_order ? ` • Beat #${anim.beat_order}` : ""}
                        </span>
                        {anim.motion && (
                          <span className="ml-2 text-[10px] text-slate-500 font-mono">
                            [Planned: {getMotionMovementLabel(anim.motion.movement)} • {getMotionIntensityLabel(anim.motion.intensity)}]
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-[10px] font-semibold">
                          🎬 {anim.animation_type}
                        </span>
                        {anim.start_scale !== undefined && anim.end_scale !== undefined && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                            🔍 {anim.start_scale.toFixed(2)}x → {anim.end_scale.toFixed(2)}x
                          </span>
                        )}
                        {anim.start_coords && anim.end_coords && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[9px]">
                            📍 ({anim.start_coords[0]?.toFixed(2)}, {anim.start_coords[1]?.toFixed(2)}) → ({anim.end_coords[0]?.toFixed(2)}, {anim.end_coords[1]?.toFixed(2)})
                          </span>
                        )}
                        {anim.frames && (
                          <span className="text-slate-500 font-mono text-[10px]">
                            {anim.frames}f {anim.duration_seconds ? `(${anim.duration_seconds.toFixed(2)}s)` : ""}
                          </span>
                        )}
                        {anim.beat_fallback_reason && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px]">
                            ⚠️ Fallback: {anim.beat_fallback_reason}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <CollapsibleJson data={output} mock={isMock} label="Raw Output" />
          </div>
        </details>
      )}
    </div>
  );
}
