"use client";

import { useMemo, useState } from "react";
import type {
  AudioIntention,
  AudioRegenerationMode,
  ImageItem,
  RenderData,
  StepOut,
  StoryboardScene,
  VideoDetail,
  VisualBeat,
  VoiceoverItem,
} from "@/lib/types";
import { getVisualIntentLabel } from "@/lib/types";
import {
  correlateBeatsWithTelemetry,
  hasVisualBeats,
  parseAndValidateStoryboard,
  resolveCorrelatedBeatTiming,
  resolveStoryboardBeatImages,
  toggleSceneAccordion,
  updateBeatInScene,
  type BeatCorrelationResult,
  type ValidatedScene,
  type ValidatedStoryboard,
} from "@/lib/storyboard";
import { CollapsibleJson } from "./CollapsibleJson";
import { VisualBeatCard } from "./VisualBeatCard";
import { ImagePreviewModal } from "./ImagePreviewModal";
import { StoryboardTimeline } from "./StoryboardTimeline";
import { StoryboardAudioSection } from "./StoryboardAudioSection";

export type { ValidatedScene, ValidatedStoryboard };

interface StoryboardOutputViewProps {
  output: unknown;
  isMock?: boolean;
  isStale?: boolean;
  onSave?: (updatedScenes: StoryboardScene[]) => Promise<void>;
  onSaveAudioIntentions?: (updatedIntentions: AudioIntention[]) => Promise<void>;
  onTriggerStandardRender?: () => Promise<void>;
  onRequestStoryboardRerun?: () => void;
  onAudioRegenerated?: (updatedVideo: VideoDetail, mode: AudioRegenerationMode) => void;
  isSaving?: boolean;
  videoId?: string;
  scriptNarration?: string;
  steps?: StepOut[];
  imageItems?: ImageItem[];
  isImagesStale?: boolean;
  voiceoverItems?: VoiceoverItem[];
  renderData?: RenderData | null;
  isRenderStale?: boolean;
  correlation?: BeatCorrelationResult | null;
}

export function StoryboardOutputView({
  output,
  isMock = false,
  isStale = false,
  onSave,
  onSaveAudioIntentions,
  onTriggerStandardRender,
  onRequestStoryboardRerun,
  onAudioRegenerated,
  isSaving = false,
  videoId,
  scriptNarration,
  steps,
  imageItems,
  isImagesStale = false,
  voiceoverItems,
  renderData,
  isRenderStale = false,
  correlation: propCorrelation,
}: StoryboardOutputViewProps) {
  const [copyStatus, setCopyStatus] = useState<Record<string, "copied" | "failed">>({});
  const [showRaw, setShowRaw] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Default all scenes to expanded so beats are immediately visible
  const [expandedBeats, setExpandedBeats] = useState<Record<number, boolean>>({});
  const [previewModalItem, setPreviewModalItem] = useState<ImageItem | null>(null);

  // Beat-level editing state
  const [editingBeatKey, setEditingBeatKey] = useState<string | null>(null);


  const handleToggleBeats = (sceneIndex: number) => {
    setExpandedBeats((prev) => toggleSceneAccordion(prev, sceneIndex));
  };

  const parsed = useMemo(() => parseAndValidateStoryboard(output), [output]);
  const scenes = useMemo(() => parsed?.scenes ?? [], [parsed]);

  const availableImageIndices = useMemo(() => {
    if (!imageItems || imageItems.length === 0 || isImagesStale) return undefined;
    return new Set(
      imageItems
        .filter((it) => it.status === "ok" && Boolean(it.file))
        .map((it) => it.index)
    );
  }, [imageItems, isImagesStale]);

  const beatImageSources = useMemo(() => {
    return resolveStoryboardBeatImages(scenes, { availableImageIndices, imageItems });
  }, [scenes, availableImageIndices, imageItems]);

  const correlation = useMemo(() => {
    if (propCorrelation) return propCorrelation;
    if (!scenes || scenes.length === 0) return null;
    return correlateBeatsWithTelemetry({
      scenes,
      voiceoverItems,
      renderData,
      isRenderStale,
    });
  }, [propCorrelation, scenes, voiceoverItems, renderData, isRenderStale]);

  const handleSelectSceneFromTimeline = (sceneIndex: number) => {
    setExpandedBeats((prev) => ({ ...prev, [sceneIndex]: true }));
    if (typeof document !== "undefined") {
      const el = document.getElementById(`scene-card-${sceneIndex}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const handleSelectBeatFromTimeline = (sceneIndex: number) => {
    setExpandedBeats((prev) => ({ ...prev, [sceneIndex]: true }));
    if (typeof document !== "undefined") {
      const el = document.getElementById(`scene-card-${sceneIndex}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const modalAllItems: ImageItem[] = useMemo(() => {
    if (imageItems && imageItems.length > 0) return imageItems;
    const items: ImageItem[] = [];
    for (const s of scenes) {
      if (s.visual_beats && s.visual_beats.length > 0) {
        for (const b of s.visual_beats) {
          items.push({
            index: s.index,
            id: b.id,
            beat_id: b.id,
            order: b.order,
            prompt: b.image_prompt || b.visual_description || "",
            prompt_hash: "",
            file: `scene_${s.index}_beat_${b.order}.png`,
            status: "ok",
            reused: Boolean(b.source_image_id),
            source_image_id: b.source_image_id,
            model: "",
            size: "",
            quality: "",
            latency_seconds: 0,
          });
        }
      } else {
        items.push({
          index: s.index,
          prompt: s.narration || "",
          prompt_hash: "",
          file: `scene_${s.index}.png`,
          status: "ok",
          reused: false,
          model: "",
          size: "",
          quality: "",
          latency_seconds: 0,
        });
      }
    }
    return items;
  }, [imageItems, scenes]);

  const activeModalScene = useMemo(() => {
    if (!previewModalItem) return undefined;
    return scenes.find((s) => s.index === previewModalItem.index);
  }, [previewModalItem, scenes]);

  // If payload shape is not recognized or has no valid scenes, defensively fallback to CollapsibleJson
  if (!parsed) {
    return (
      <CollapsibleJson
        data={output}
        mock={isMock}
        defaultOpen={true}
        label="Storyboard payload (unrecognized shape)"
      />
    );
  }

  const {
    visual_style,
    style_source,
    total_seconds,
    warnings,
    meta,
    audio_intentions,
    resolved_audio_plan,
    audioValidationErrors,
  } = parsed;

  const isAudioDirectionStale = Boolean(meta?.audio_direction_stale);

  const isOutsideRecommended = total_seconds < 45 || total_seconds > 60;

  // Beat-level save handler: updates ONLY the edited beat, preserving sibling beats and scene context
  const handleSaveBeat = async (
    sceneIndex: number,
    beatIdOrOrder: string | number,
    updates: Partial<VisualBeat>
  ) => {
    if (!onSave) return;
    const updatedScenes = updateBeatInScene(scenes, sceneIndex, beatIdOrOrder, updates);
    await onSave(updatedScenes);
    setEditingBeatKey(null);
  };


  const handleCopy = async (key: string, textToCopy: string) => {
    if (isStale) return;

    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(textToCopy);
      setCopyStatus((prev) => ({ ...prev, [key]: "copied" }));
      setTimeout(() => {
        setCopyStatus((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }, 2000);
    } catch {
      setCopyStatus((prev) => ({ ...prev, [key]: "failed" }));
      setTimeout(() => {
        setCopyStatus((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }, 2500);
    }
  };

  return (
    <div className="space-y-4">
      {/* Validation Errors Box */}
      {parsed.validationErrors && parsed.validationErrors.length > 0 && (
        <div className="rounded-lg bg-red-50 border border-red-300 p-3.5 text-xs text-red-900">
          <div className="font-bold flex items-center gap-1.5 mb-1.5 text-red-800">
            <span>❌</span> Storyboard Validation Errors ({parsed.validationErrors.length}):
          </div>
          <p className="text-red-700 mb-2">
            The storyboard contains validation errors (visual beats or audio planning). Downstream steps cannot proceed until resolved:
          </p>
          <ul className="list-disc list-inside space-y-1 text-red-800 font-mono text-[11px]">
            {parsed.validationErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Warnings Box */}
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

      {/* Summary Header Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-bold text-sm text-slate-900">
              {scenes.length} {scenes.length === 1 ? "Scene" : "Scenes"}
            </span>
            <span className="text-slate-300">•</span>
            <span className="font-semibold text-sm text-indigo-700">
              {total_seconds.toFixed(1)} s
            </span>

            {/* Informational note when outside 45-60s recommended range */}
            {isOutsideRecommended && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                <span>ℹ️</span> {total_seconds < 45 ? "Under recommended 45–60s" : "Over recommended 45–60s"}
              </span>
            )}

            {/* Render Telemetry Summary Badges */}
            {correlation && (
              <>
                <span className="text-slate-300">•</span>
                {correlation.renderedBeatsCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span>🎬</span> {correlation.renderedBeatsCount}/{correlation.totalBeatsCount} Beats Rendered
                  </span>
                )}
                {correlation.sceneFallbacks.size > 0 && (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200"
                    title={`Scenes ${Array.from(correlation.sceneFallbacks.keys()).join(", ")} reverted to scene-level Ken Burns`}
                  >
                    <span>⚠️</span> {correlation.sceneFallbacks.size}{" "}
                    {correlation.sceneFallbacks.size === 1 ? "Scene" : "Scenes"} Fallback
                  </span>
                )}
                {correlation.isRenderStale && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
                    <span>🔄</span> Telemetry Stale
                  </span>
                )}
              </>
            )}
          </div>

          {/* Style Source Badge */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-400">Style:</span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                style_source === "channel"
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                  : "bg-slate-100 text-slate-700 border-slate-200"
              }`}
            >
              {style_source === "channel" ? "Channel style" : "Default style"}
            </span>
          </div>
        </div>

        {/* Visual Style Text */}
        {visual_style && (
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              Visual Direction
            </span>
            <p className="text-slate-700 leading-relaxed font-sans italic">&ldquo;{visual_style}&rdquo;</p>
          </div>
        )}

        {/* Segmented Timeline Bar */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 px-0.5">
            <span>Scene timeline share</span>
            <span>Hover or focus segment for duration</span>
          </div>

          <div
            role="progressbar"
            aria-label="Scene duration distribution"
            aria-valuemin={0}
            aria-valuemax={total_seconds}
            aria-valuenow={total_seconds}
            className="h-6 rounded-lg overflow-hidden flex w-full border border-slate-200 bg-slate-100 shadow-inner"
          >
            {scenes.map((scene, idx) => {
              const sharePercent = total_seconds > 0 ? (scene.est_seconds / total_seconds) * 100 : 0;
              const showLabel = sharePercent >= 8;

              const segmentBg =
                idx % 2 === 0
                  ? "bg-indigo-600 hover:bg-indigo-500 focus:bg-indigo-500 text-white"
                  : "bg-indigo-500 hover:bg-indigo-400 focus:bg-indigo-400 text-white";

              return (
                <div
                  key={scene.index}
                  tabIndex={0}
                  style={{ width: `${sharePercent}%` }}
                  title={`Scene ${scene.index}: ${scene.est_seconds.toFixed(1)}s (${sharePercent.toFixed(1)}%)`}
                  className={`${segmentBg} h-full border-r border-indigo-700/30 last:border-r-0 flex items-center justify-center text-[10px] font-bold transition-colors cursor-pointer outline-none focus:ring-2 focus:ring-indigo-700 select-none overflow-hidden shrink-0`}
                >
                  {showLabel && <span>#{scene.index}</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Storyboard Visual Beat Timeline */}
      {correlation && (
        <StoryboardTimeline
          correlation={correlation}
          totalDurationSeconds={total_seconds}
          title="Storyboard Visual Beat Timeline"
          onSelectScene={handleSelectSceneFromTimeline}
          onSelectBeat={handleSelectBeatFromTimeline}
        />
      )}

      {/* Canonical Storyboard Audio Management Section */}
      <StoryboardAudioSection
        videoId={videoId}
        scenes={scenes}
        scriptNarration={scriptNarration}
        audioIntentions={audio_intentions ?? []}
        resolvedAudioPlan={resolved_audio_plan}
        meta={meta}
        audioValidationErrors={audioValidationErrors ?? []}
        isAudioDirectionStale={isAudioDirectionStale}
        isStoryboardStale={isStale}
        isStoryboardInvalid={!parsed.isValid}
        isRenderStale={isRenderStale}
        renderData={renderData}
        steps={steps}
        onSaveAudioIntentions={onSaveAudioIntentions}
        onTriggerStandardRender={onTriggerStandardRender}
        onRequestStoryboardRerun={onRequestStoryboardRerun}
        onAudioRegenerated={onAudioRegenerated}
        isSaving={isSaving}
      />

      {/* Narrative Scene Groups in Sequential Order */}
      <div className="space-y-4">
        {scenes.map((scene) => {
          const sceneFallbackReason = correlation?.sceneFallbacks.get(scene.index);
          const beatsInScene = scene.visual_beats ?? [];
          const renderedBeatsInScene = beatsInScene.filter((b) => {
            const beatKey = b.id || `${scene.index}_${b.order}`;
            return correlation?.beatTelemetry.get(beatKey)?.status === "rendered";
          }).length;

          // Default accordion state is open if not explicitly closed
          const isAccordionOpen = expandedBeats[scene.index] !== false;

          return (
            <div
              key={scene.index}
              id={`scene-card-${scene.index}`}
              className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3.5 transition hover:border-slate-300 scroll-mt-6"
            >
              {/* Scene Group Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-2.5 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600 text-white font-bold text-xs shadow-2xs">
                    {scene.index}
                  </span>
                  <span className="font-bold text-sm text-slate-900">
                    Scene {scene.index}
                  </span>

                  {scene.visual_intent && (
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                      title={`Visual Intent: ${getVisualIntentLabel(scene.visual_intent)}`}
                    >
                      {getVisualIntentLabel(scene.visual_intent)}
                    </span>
                  )}

                  {scene.environment && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-slate-50 text-slate-600 border border-slate-200"
                      title={`Environment: ${scene.environment}`}
                    >
                      <span className="text-slate-400">Env:</span> {scene.environment}
                    </span>
                  )}

                  <span className="text-xs text-slate-500 font-medium">
                    ~{scene.est_seconds.toFixed(1)}s
                  </span>

                  {/* Beats Count Badge */}
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {beatsInScene.length} {beatsInScene.length === 1 ? "Beat" : "Beats"}
                  </span>

                  {/* Scene Telemetry Status Badges */}
                  {sceneFallbackReason ? (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"
                      title={`Scene reverted to scene-level Ken Burns: ${sceneFallbackReason}`}
                    >
                      <span>⚠️</span> Ken Burns Fallback
                    </span>
                  ) : renderedBeatsInScene > 0 ? (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                      title={`${renderedBeatsInScene} of ${beatsInScene.length} visual beats rendered`}
                    >
                      <span>✓</span>{" "}
                      {renderedBeatsInScene === beatsInScene.length
                        ? "All Beats Rendered"
                        : `${renderedBeatsInScene}/${beatsInScene.length} Beats Rendered`}
                    </span>
                  ) : null}
                </div>

                {/* Scene Action Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isStale}
                    onClick={() => handleCopy(`narration-${scene.index}`, scene.narration)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shadow-2xs"
                  >
                    {copyStatus[`narration-${scene.index}`] === "copied" ? (
                      <span className="text-emerald-600 font-semibold">✓ Copied</span>
                    ) : (
                      "Copy Narration"
                    )}
                  </button>
                </div>
              </div>

              {/* Scene Shared Narration (Read-only - Creative package narration is authoritative) */}
              <div className="rounded-lg bg-slate-50/70 border border-slate-200/70 p-3 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Scene Narration Context (Read-only)
                  </span>
                  <span className="text-[10px] text-slate-400 italic">Authoritative Script</span>
                </div>
                <p className="text-xs text-slate-800 leading-relaxed font-serif whitespace-pre-wrap">
                  {scene.narration}
                </p>
              </div>

              {/* Scene Entity Bindings (if present) */}
              {scene.entity_bindings && typeof scene.entity_bindings === "object" && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] bg-slate-50/80 p-2 rounded-lg border border-slate-200">
                  <span className="font-bold text-slate-500 uppercase tracking-wider">
                    Scene Bindings:
                  </span>
                  {Object.entries(scene.entity_bindings).map(([key, val]) => (
                    <span
                      key={key}
                      className="inline-flex items-center px-1.5 py-0.5 rounded bg-white text-slate-700 border border-slate-200 font-mono text-[9px]"
                    >
                      <span className="text-slate-400 mr-1">{key}:</span>
                      {typeof val === "object" && val !== null ? JSON.stringify(val) : String(val)}
                    </span>
                  ))}
                </div>
              )}

              {/* Missing Visual Beats Alert for scenes without beats */}
              {(!scene.visual_beats || scene.visual_beats.length === 0) && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
                  <span className="font-bold">Missing Visual Beats:</span> This scene has no visual beats. Storyboard regeneration is required.
                </div>
              )}

              {/* Visual Beats Section */}
              {hasVisualBeats(scene) && (
                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleToggleBeats(scene.index)}
                    aria-expanded={isAccordionOpen}
                    aria-controls={`scene-${scene.index}-beats-panel`}
                    className="w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100/80 border border-slate-200/70 text-xs text-slate-700 transition cursor-pointer select-none group"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span>🎬</span> Visual Shots ({beatsInScene.length})
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 group-hover:text-slate-800 flex items-center gap-1">
                      {isAccordionOpen ? "▲ Hide beats" : "▼ Show beats"}
                    </span>
                  </button>

                  {isAccordionOpen && (
                    <div
                      id={`scene-${scene.index}-beats-panel`}
                      className="mt-3 space-y-3 pl-2 sm:pl-3 border-l-2 border-indigo-200"
                    >
                      {beatsInScene.map((beat) => {
                        const beatKey = beat.id || `${scene.index}_${beat.order}`;
                        return (
                          <VisualBeatCard
                            key={beatKey}
                            beat={beat}
                            sceneIndex={scene.index}
                            videoId={videoId}
                            imageSource={beatImageSources.get(beatKey)}
                            onPreviewImage={(scIdx, file) => {
                              const found = imageItems?.find(
                                (it) =>
                                  (file && it.file === file) ||
                                  (it.id && it.id === beat.id) ||
                                  (it.beat_id && it.beat_id === beat.id) ||
                                  (it.index === scIdx && it.order === beat.order)
                              );
                              if (found) {
                                setPreviewModalItem(found);
                              } else {
                                setPreviewModalItem({
                                  index: scIdx,
                                  id: beat.id,
                                  beat_id: beat.id,
                                  order: beat.order,
                                  prompt: beat.image_prompt || beat.visual_description || "",
                                  prompt_hash: "",
                                  file: file || `scene_${scIdx}.png`,
                                  status: "ok",
                                  reused: Boolean(beat.source_image_id),
                                  source_image_id: beat.source_image_id,
                                  model: "",
                                  size: "",
                                  quality: "",
                                  latency_seconds: 0,
                                });
                              }
                            }}
                            telemetry={correlation?.beatTelemetry.get(beatKey)}
                            resolvedTiming={
                              correlation
                                ? resolveCorrelatedBeatTiming(beat, scene.index, correlation)
                                : undefined
                            }
                            isEditing={editingBeatKey === beatKey}
                            onEdit={() => setEditingBeatKey(beatKey)}
                            onSaveEdit={(updates) =>
                              handleSaveBeat(scene.index, beat.id || beat.order, updates)
                            }
                            onCancelEdit={() => setEditingBeatKey(null)}
                            isSaving={isSaving}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Details & Metadata Section */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setDetailsOpen(!detailsOpen)}
          className="w-full flex items-center justify-between px-3 py-2 bg-slate-100 hover:bg-slate-200/80 cursor-pointer transition select-none text-left"
        >
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Details & Metadata</span>
            {meta?.provider && (
              <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                {meta.provider} : {meta.model || "default"}
              </span>
            )}
          </div>
          <span className="text-slate-500 font-mono text-xs">
            {detailsOpen ? "▲ Hide details" : "▼ Show details"}
          </span>
        </button>

        {detailsOpen && (
          <div className="p-3.5 space-y-3 bg-white border-t border-slate-200">
            {meta ? (
              <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                <div>
                  <span className="text-slate-400 block">Latency:</span>
                  <span className="font-medium text-slate-800">
                    {meta.latency_seconds !== undefined
                      ? `${meta.latency_seconds.toFixed(2)}s`
                      : "N/A"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Cumulative Tokens (In / Out):</span>
                  <span className="font-medium text-slate-800">
                    {meta.input_tokens ?? 0} / {meta.output_tokens ?? 0}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Last Attempt Output Tokens:</span>
                  <span className="font-medium text-slate-800">
                    {meta.last_attempt_output_tokens !== undefined
                      ? meta.last_attempt_output_tokens
                      : (meta.output_tokens ?? 0)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Attempts:</span>
                  <span className="font-medium text-slate-800">{meta.attempts ?? 1}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Reasoning Tokens:</span>
                  <span className="font-medium text-slate-800">{meta.reasoning_tokens ?? 0}</span>
                </div>
                {meta.prompt_version && (
                  <div>
                    <span className="text-slate-400 block">Prompt Version:</span>
                    <span className="font-medium text-slate-800">{meta.prompt_version}</span>
                  </div>
                )}
                {meta.task && (
                  <div>
                    <span className="text-slate-400 block">Task:</span>
                    <span className="font-medium text-slate-800">{meta.task}</span>
                  </div>
                )}
                {meta.revision !== undefined && meta.revision !== null && (
                  <div>
                    <span className="text-slate-400 block">Revision:</span>
                    <span className="font-medium text-slate-800">
                      {meta.revision ? "true" : "false"}
                    </span>
                  </div>
                )}
              </div>

              {(meta.visual_storyboard_model ||
                meta.audio_plan_model ||
                meta.audio_plan_outcome ||
                meta.audio_plan_identity_hash) && (
                <div
                  className="pt-3 border-t border-slate-100 space-y-2.5 text-[11px]"
                  data-testid="storyboard-stage-telemetry"
                >
                  {(meta.visual_storyboard_model ||
                    meta.visual_storyboard_latency_seconds !== undefined ||
                    meta.audio_plan_model ||
                    meta.audio_plan_latency_seconds !== undefined) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(meta.visual_storyboard_model ||
                        meta.visual_storyboard_latency_seconds !== undefined) && (
                        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Visual Storyboard Stage
                          </span>
                          <p className="text-slate-700 font-mono text-[10px]">
                            {meta.visual_storyboard_provider || meta.provider || "llm"} :{" "}
                            {meta.visual_storyboard_model || meta.model || "default"}
                            {meta.visual_storyboard_prompt_version
                              ? ` (${meta.visual_storyboard_prompt_version})`
                              : ""}
                          </p>
                          <p className="text-slate-600 text-[10px]">
                            Attempts: {meta.visual_storyboard_attempts ?? meta.attempts ?? 1}
                            {meta.visual_storyboard_latency_seconds !== undefined
                              ? ` • ${meta.visual_storyboard_latency_seconds.toFixed(2)}s`
                              : ""}
                            {meta.visual_storyboard_input_tokens !== undefined
                              ? ` • ${meta.visual_storyboard_input_tokens}/${meta.visual_storyboard_output_tokens ?? 0} tok`
                              : ""}
                          </p>
                        </div>
                      )}

                      {(meta.audio_plan_model ||
                        meta.audio_plan_latency_seconds !== undefined ||
                        meta.audio_plan_outcome) && (
                        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Dedicated AI Audio Planning Stage
                          </span>
                          <p className="text-slate-700 font-mono text-[10px]">
                            {meta.audio_plan_provider || "local"} :{" "}
                            {meta.audio_plan_model || "n/a"}
                            {meta.audio_plan_prompt_version
                              ? ` (${meta.audio_plan_prompt_version})`
                              : ""}
                          </p>
                          <p className="text-slate-600 text-[10px]">
                            Attempts: {meta.audio_plan_attempts ?? 0}
                            {meta.audio_plan_latency_seconds !== undefined
                              ? ` • ${meta.audio_plan_latency_seconds.toFixed(2)}s`
                              : ""}
                            {meta.audio_plan_input_tokens !== undefined
                              ? ` • ${meta.audio_plan_input_tokens}/${meta.audio_plan_output_tokens ?? 0} tok`
                              : ""}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {(meta.audio_direction_hash ||
                    meta.storyboard_visual_context_hash ||
                    meta.audio_plan_identity_hash) && (
                    <div className="rounded bg-slate-50 border border-slate-200 p-2 text-[10px] font-mono text-slate-500 space-y-0.5 break-all">
                      {meta.audio_direction_hash && (
                        <div>audio_direction_hash: {meta.audio_direction_hash}</div>
                      )}
                      {meta.storyboard_visual_context_hash && (
                        <div>
                          storyboard_visual_context_hash: {meta.storyboard_visual_context_hash}
                        </div>
                      )}
                      {meta.audio_plan_identity_hash && (
                        <div>audio_plan_identity_hash: {meta.audio_plan_identity_hash}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
            ) : (
              <p className="text-slate-400 italic text-xs">No generation metadata available.</p>
            )}

            {/* Raw JSON toggle */}
            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRaw(!showRaw)}
                className="text-[11px] font-mono text-slate-500 hover:text-slate-700 underline cursor-pointer"
              >
                {showRaw ? "Hide raw JSON" : "View raw output payload"}
              </button>
              {showRaw && (
                <div className="mt-2 p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto max-h-60">
                  <pre>{JSON.stringify(output, null, 2)}</pre>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Beat Thumbnail Preview Modal */}
      {videoId && previewModalItem && (
        <ImagePreviewModal
          videoId={videoId}
          isOpen={previewModalItem !== null}
          item={previewModalItem}
          allItems={modalAllItems}
          narrationSnippet={activeModalScene?.narration}
          shotType={previewModalItem.shot_type as string | undefined}
          onClose={() => setPreviewModalItem(null)}
          onSelectScene={(it) => setPreviewModalItem(it)}
        />
      )}
    </div>
  );
}
