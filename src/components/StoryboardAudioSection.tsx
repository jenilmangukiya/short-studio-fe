"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  AudioAssetType,
  AudioIntention,
  AudioLibraryAssetOut,
  AudioRegenerationMode,
  RenderData,
  ResolvedAudioItem,
  ResolvedAudioPlan,
  StepOut,
  StoryboardMeta,
  StoryboardScene,
  VideoDetail,
} from "@/lib/types";
import {
  AUDIO_ASSET_TYPES,
  AUDIO_CATEGORY_LABELS,
  correlateIntentionWithRenderMix,
  createDefaultAudioIntention,
  deriveAssetDisplayName,
  formatTimingAnchor,
  getDurationModeLabel,
  getMusicDecisionDisplay,
  getPlaybackBehaviorLabel,
  getProminenceLabel,
  getResolutionStatusDisplay,
  getSoundDesignDecisionDisplay,
  groupAudioIntentionsByCategory,
  resolveStoryboardAudioPlanDiagnostics,
  validateAudioIntentionsList,
} from "@/lib/audio";
import { collectUniqueResolvedAssetIds } from "@/lib/audio-timeline";
import { AudioIntentionEditorModal } from "./AudioIntentionEditorModal";
import { AudioLibraryBrowser } from "./AudioLibraryBrowser";
import { AudioPlanRegenerateControls } from "./AudioPlanRegenerateControls";
import { AudioPreviewPlayer } from "./AudioPreviewPlayer";
import { AudioRegenerationControls } from "./AudioRegenerationControls";

interface StoryboardAudioSectionProps {
  videoId?: string;
  scenes: StoryboardScene[];
  scriptNarration?: string;
  audioIntentions: AudioIntention[];
  resolvedAudioPlan?: ResolvedAudioPlan | null;
  meta?: StoryboardMeta | null;
  audioValidationErrors?: string[];
  isAudioDirectionStale?: boolean;
  isStoryboardStale?: boolean;
  isStoryboardInvalid?: boolean;
  isRenderStale?: boolean;
  renderData?: RenderData | null;
  steps?: StepOut[];
  onSaveAudioIntentions?: (updatedIntentions: AudioIntention[]) => Promise<void>;
  onTriggerStandardRender?: () => Promise<void>;
  onRequestStoryboardRerun?: () => void;
  onAudioRegenerated?: (updatedVideo: VideoDetail, mode: AudioRegenerationMode) => void;
  isSaving?: boolean;
}

const CATEGORY_ICONS: Record<AudioAssetType, string> = {
  music: "🎵",
  ambience: "🌊",
  sfx: "🔊",
};

function AudioIntentionCard({
  intention,
  resolved,
  hydratedAsset,
  renderData,
  isRenderStale,
  isAudioDirectionStale,
  canEdit,
  onEdit,
  onRemove,
}: {
  intention: AudioIntention;
  resolved?: ResolvedAudioItem;
  hydratedAsset?: AudioLibraryAssetOut;
  renderData?: RenderData | null;
  isRenderStale?: boolean;
  isAudioDirectionStale?: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const statusInfo = resolved ? getResolutionStatusDisplay(resolved.status) : null;
  const audioMix = renderData?.audio_mix;
  const mixCorrelation = useMemo(
    () =>
      !isRenderStale && audioMix
        ? correlateIntentionWithRenderMix(
            intention.intention_id,
            resolved,
            audioMix
          )
        : { mixedClips: [], omissions: [], state: "pending" as const },
    [intention.intention_id, isRenderStale, audioMix, resolved]
  );

  const isSynthesizedFromBible = !canEdit && intention.intention_id.startsWith("music_");

  return (
    <div
      className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-2xs"
      data-testid={`audio-intention-card-${intention.intention_id}`}
    >
      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 pb-2 border-b border-slate-100">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
              {intention.intention_id}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 capitalize">
              {intention.prominence}
            </span>
            {isSynthesizedFromBible && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                From Characters & World Direction
              </span>
            )}
            {statusInfo && !isAudioDirectionStale && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusInfo.badgeClass}`}
                data-testid={`resolution-status-${intention.intention_id}`}
              >
                {statusInfo.label}
              </span>
            )}
            {!isAudioDirectionStale && mixCorrelation.state === "mixed" && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                data-testid={`mix-state-${intention.intention_id}`}
              >
                ✓ Mixed in Render ({mixCorrelation.mixedClips.length}{" "}
                {mixCorrelation.mixedClips.length === 1 ? "placement" : "placements"})
              </span>
            )}
            {!isAudioDirectionStale && mixCorrelation.state === "omitted" && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-300"
                data-testid={`mix-state-${intention.intention_id}`}
              >
                ⚠ Omitted in Render
              </span>
            )}
          </div>
          <p className="text-xs font-semibold text-slate-900 pt-1">
            {intention.description || (
              <span className="text-slate-400 italic">No description</span>
            )}
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onEdit}
              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
              data-testid={`edit-intention-${intention.intention_id}`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="px-2.5 py-1 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold cursor-pointer"
              data-testid={`remove-intention-${intention.intention_id}`}
            >
              Remove
            </button>
          </div>
        )}
      </div>

      {/* Three-Column Distinction: Requested vs Backend Selected vs Executed Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-[11px]">
        {/* 1. What the AI / Creator Requested */}
        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            1. Creative Intention (Requested)
          </span>
          {intention.narrative_purpose && (
            <p className="text-slate-700">
              <span className="font-semibold text-slate-500">Purpose:</span>{" "}
              {intention.narrative_purpose}
            </p>
          )}
          <p className="text-slate-700">
            <span className="font-semibold text-slate-500">Timing Anchor:</span>{" "}
            {formatTimingAnchor(intention.anchor)}
          </p>
          <p className="text-slate-700">
            <span className="font-semibold text-slate-500">Playback:</span>{" "}
            {getPlaybackBehaviorLabel(intention.playback.behavior)} •{" "}
            {getDurationModeLabel(intention.playback.duration_mode)}
            {intention.playback.target_duration_seconds
              ? ` (${intention.playback.target_duration_seconds}s)`
              : ""}
            {intention.playback.behavior === "repeated_events" &&
            intention.playback.repeat_count
              ? ` • ${intention.playback.repeat_count}x`
              : ""}
          </p>
          <p className="text-slate-700">
            <span className="font-semibold text-slate-500">Prominence:</span>{" "}
            {getProminenceLabel(intention.prominence)}
          </p>
          <p className="text-slate-600">
            <span className="font-semibold text-slate-500">Creative Substitution:</span>{" "}
            {intention.allow_creative_substitution ? "Permitted" : "Exact factual match only"}
          </p>
        </div>

        {/* 2. What the Backend Selected */}
        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            2. Backend Asset Selection
          </span>

          {isAudioDirectionStale ? (
            <p className="text-amber-800 italic">
              Previous selection hidden as current — Characters & World audio direction changed.
            </p>
          ) : !resolved ? (
            <p className="text-slate-400 italic">
              Not yet resolved by backend. Save audio intentions to run server-side asset resolution.
            </p>
          ) : resolved.status === "resolved" ? (
            (() => {
              const summary = resolved.selected_asset_summary;
              const assetId = summary?.id || resolved.selected_asset_id || "";
              const assetName =
                summary?.name ||
                hydratedAsset?.name ||
                deriveAssetDisplayName(
                  resolved.selected_asset_id,
                  resolved.selected_asset_path
                );
              const assetDescription =
                summary?.description || hydratedAsset?.description;
              const assetDuration =
                summary?.duration_seconds ??
                hydratedAsset?.duration_seconds ??
                resolved.selected_asset_duration_seconds;
              const licenseId =
                summary?.license_id || hydratedAsset?.license?.license_id;
              const sourceProvider =
                summary?.source_provider || hydratedAsset?.license?.source_provider;
              const creator = summary?.creator || hydratedAsset?.license?.creator;
              const commercialAllowed =
                summary?.commercial_use_allowed ??
                hydratedAsset?.license?.commercial_use_allowed;
              const attributionRequired =
                summary?.attribution_required ??
                hydratedAsset?.license?.attribution_required;
              const attributionText =
                summary?.attribution_text ||
                hydratedAsset?.license?.attribution_text;
              const isEligible =
                summary?.eligible_for_production ??
                hydratedAsset?.eligible_for_production;

              return (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="font-bold text-slate-900"
                      data-testid={`resolved-asset-name-${intention.intention_id}`}
                    >
                      {assetName}
                    </span>
                    {assetId && (
                      <span className="font-mono text-[10px] text-slate-500">
                        ({assetId})
                      </span>
                    )}
                  </div>

                  {assetDescription && (
                    <p className="text-slate-600 leading-snug">
                      {assetDescription}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {resolved.used_creative_substitution ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                        Creative Substitution (Not Exact Match)
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-medium">
                        Direct Factual Match
                      </span>
                    )}
                    {resolved.reused_previous_selection && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10px]">
                        Reused Selection
                      </span>
                    )}
                    {isEligible === true && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]">
                        Production Eligible
                      </span>
                    )}
                    {isEligible === false && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-semibold">
                        Excluded From Production
                      </span>
                    )}
                  </div>

                  <p className="text-slate-700">
                    <span className="font-semibold text-slate-500">
                      Category / Duration:
                    </span>{" "}
                    {AUDIO_CATEGORY_LABELS[intention.asset_type]}
                    {assetDuration != null
                      ? ` • ${assetDuration.toFixed(1)}s source`
                      : ""}
                    {resolved.match_score != null
                      ? ` • Score ${resolved.match_score.toFixed(2)}`
                      : ""}
                  </p>

                  {(licenseId || sourceProvider || creator) && (
                    <p className="text-slate-600 text-[11px]">
                      <span className="font-semibold text-slate-500">
                        License / Source:
                      </span>{" "}
                      {[licenseId, sourceProvider, creator ? `by ${creator}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                      {commercialAllowed === true ? " · Commercial OK" : ""}
                      {attributionRequired
                        ? ` · Attribution required${
                            attributionText ? `: ${attributionText}` : ""
                          }`
                        : ""}
                    </p>
                  )}

                  {hydratedAsset &&
                    (hydratedAsset.moods.length > 0 ||
                      hydratedAsset.tags.length > 0 ||
                      hydratedAsset.usable_regions.length > 0) && (
                      <p className="text-slate-500 text-[10px]">
                        {hydratedAsset.moods.length > 0
                          ? `Moods: ${hydratedAsset.moods.slice(0, 4).join(", ")}`
                          : ""}
                        {hydratedAsset.usable_regions.length > 0
                          ? `${hydratedAsset.moods.length > 0 ? " • " : ""}${
                              hydratedAsset.usable_regions.length
                            } verified region(s)`
                          : ""}
                      </p>
                    )}

                  {resolved.selection_rationale && (
                    <p className="text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-500">
                        Rationale:
                      </span>{" "}
                      {resolved.selection_rationale}
                    </p>
                  )}

                  {resolved.playback_plan && (
                    <p className="text-slate-600">
                      <span className="font-semibold text-slate-500">
                        Suitability:
                      </span>{" "}
                      {resolved.playback_plan.loop_strategy !== "none"
                        ? `Loop strategy: ${resolved.playback_plan.loop_strategy.replace(
                            /_/g,
                            " "
                          )} (${
                            resolved.playback_plan.loop_verified
                              ? "loop verified"
                              : "unverified loop"
                          })`
                        : `Single span (${resolved.playback_plan.behavior.replace(
                            /_/g,
                            " "
                          )})`}
                      {resolved.playback_plan.source_region
                        ? ` • Region ${resolved.playback_plan.source_region.start_sec.toFixed(
                            1
                          )}s–${resolved.playback_plan.source_region.end_sec.toFixed(
                            1
                          )}s (${
                            resolved.playback_plan.source_region
                              .verification_status
                          })`
                        : ""}
                    </p>
                  )}

                  {assetId && (
                    <div className="pt-1">
                      <AudioPreviewPlayer
                        assetId={assetId}
                        assetName={assetName}
                        durationSeconds={assetDuration ?? 0}
                        availableOnDisk={hydratedAsset?.available_on_disk ?? true}
                        compact={true}
                        label="Original source recording"
                      />
                    </div>
                  )}

                  {hydratedAsset?.quality_notes &&
                    hydratedAsset.quality_notes.length > 0 && (
                      <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded p-1.5 text-[10px]">
                        Library note: {hydratedAsset.quality_notes.join(" • ")}
                      </div>
                    )}

                  {resolved.quality_warnings &&
                    resolved.quality_warnings.length > 0 && (
                      <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded p-1.5 text-[10px]">
                        {resolved.quality_warnings.join(" • ")}
                      </div>
                    )}
                </>
              );
            })()
          ) : resolved.status === "omitted_silence" || intention.playback.behavior === "silence" ? (
            <div className="space-y-1 text-slate-600">
              <p className="font-semibold text-indigo-900">
                Intentional silence cue — no audio asset selected.
              </p>
              <p className="text-[10px] text-slate-500">
                Silence cues omit adding a sound recording for this moment; they do not mute overlapping continuous music or ambience beds.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="font-semibold text-amber-900">
                No suitable asset selected ({statusInfo?.label})
              </p>
              {resolved.unresolved_reason && (
                <p className="text-amber-800">{resolved.unresolved_reason}</p>
              )}
              <p className="text-[10px] text-slate-500">
                Optional sound will be omitted cleanly if no eligible match is available; music, ambience, and SFX are all optional.
              </p>
            </div>
          )}
        </div>

        {/* 3. What Was Actually Mixed in Render */}
        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            3. Executed in Render
          </span>
          {isAudioDirectionStale ? (
            <p className="text-amber-800 italic">
              Render mix telemetry is invalidated until Storyboard audio is updated.
            </p>
          ) : isRenderStale ? (
            <p className="text-amber-700 italic">
              Render output is stale — regenerate audio or run render to verify executed mix.
            </p>
          ) : !renderData?.audio_mix ? (
            <p className="text-slate-400 italic">
              Render has not executed yet.
            </p>
          ) : mixCorrelation.state === "mixed" ? (
            <div className="space-y-1">
              <p className="text-emerald-800 font-semibold">
                Mixed into final soundtrack ({mixCorrelation.mixedClips.length}{" "}
                {mixCorrelation.mixedClips.length === 1 ? "clip" : "clips"})
              </p>
              {mixCorrelation.mixedClips.map((c, idx) => (
                <p key={idx} className="text-slate-600 font-mono text-[10px]">
                  {c.placement_id}: bus={c.bus}, prominence={c.prominence}
                </p>
              ))}
            </div>
          ) : intention.playback.behavior === "silence" ||
            resolved?.status === "omitted_silence" ? (
            <p className="text-slate-600 italic">
              Not mixed (silence cue adds no audio clip and creates no mute interval).
            </p>
          ) : mixCorrelation.state === "omitted" ? (
            <div className="space-y-1">
              <p className="text-amber-900 font-semibold">Omitted during render</p>
              {mixCorrelation.omissions.map((om, idx) => (
                <p key={idx} className="text-amber-800 text-[10px]">
                  [{om.reason_code}] {om.reason}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-slate-500 italic">
              Not included in current render telemetry.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function StoryboardAudioSection({
  videoId,
  scenes,
  scriptNarration = "",
  audioIntentions,
  resolvedAudioPlan,
  meta,
  audioValidationErrors = [],
  isAudioDirectionStale = false,
  isStoryboardStale = false,
  isStoryboardInvalid = false,
  isRenderStale = false,
  renderData,
  steps = [],
  onSaveAudioIntentions,
  onTriggerStandardRender,
  onRequestStoryboardRerun,
  onAudioRegenerated,
  isSaving = false,
}: StoryboardAudioSectionProps) {
  const [draftIntentions, setDraftIntentions] = useState<AudioIntention[] | null>(null);
  const [editorState, setEditorState] = useState<{
    mode: "create" | "edit";
    intention: AudioIntention;
    index?: number;
  } | null>(null);
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const activeIntentions = draftIntentions ?? audioIntentions;
  const hasUnsavedChanges = draftIntentions !== null;

  const resolvedIds = useMemo(
    () =>
      isAudioDirectionStale
        ? []
        : collectUniqueResolvedAssetIds(resolvedAudioPlan),
    [isAudioDirectionStale, resolvedAudioPlan]
  );

  const { data: hydratedBatch } = useQuery({
    queryKey: ["audio-library-batch", resolvedIds],
    queryFn: () =>
      api.audioLibrary.listAssets({
        ids: resolvedIds,
        limit: resolvedIds.length,
      }),
    enabled: resolvedIds.length > 0,
    staleTime: 60 * 1000,
  });

  const hydratedAssetsById = useMemo(() => {
    const map: Record<string, AudioLibraryAssetOut> = {};
    if (hydratedBatch?.items) {
      for (const item of hydratedBatch.items) {
        map[item.id] = item;
      }
    }
    return map;
  }, [hydratedBatch]);

  const grouped = useMemo(
    () =>
      groupAudioIntentionsByCategory(
        activeIntentions,
        isAudioDirectionStale ? null : resolvedAudioPlan
      ),
    [activeIntentions, isAudioDirectionStale, resolvedAudioPlan]
  );

  const draftValidationErrors = useMemo(
    () =>
      draftIntentions
        ? validateAudioIntentionsList(draftIntentions, scenes, scriptNarration)
        : audioValidationErrors,
    [draftIntentions, audioValidationErrors, scenes, scriptNarration]
  );

  const canEdit = Boolean(onSaveAudioIntentions) && !isStoryboardStale;

  const handleOpenAdd = (category: AudioAssetType) => {
    const newIntention = createDefaultAudioIntention(
      category,
      activeIntentions,
      scenes[0]?.index ?? 1
    );
    setEditorState({ mode: "create", intention: newIntention });
  };

  const handleOpenEdit = (intention: AudioIntention) => {
    const idx = activeIntentions.findIndex(
      (it) => it.intention_id === intention.intention_id
    );
    if (idx < 0) return;
    setEditorState({ mode: "edit", intention, index: idx });
  };

  const handleRemove = (intentionId: string) => {
    const next = activeIntentions.filter((it) => it.intention_id !== intentionId);
    setDraftIntentions(next);
    setSaveError(null);
  };

  const handleSaveFromModal = (updated: AudioIntention) => {
    if (!editorState) return;
    if (editorState.mode === "create") {
      setDraftIntentions([...activeIntentions, updated]);
    } else if (editorState.index !== undefined) {
      setDraftIntentions(
        activeIntentions.map((it, idx) => (idx === editorState.index ? updated : it))
      );
    }
    setEditorState(null);
    setSaveError(null);
  };

  const handleSaveIntentionsToBackend = async () => {
    if (!onSaveAudioIntentions || !draftIntentions || draftValidationErrors.length > 0) {
      return;
    }
    setSaveError(null);
    try {
      await onSaveAudioIntentions(draftIntentions);
      setDraftIntentions(null);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save audio intentions."
      );
    }
  };

  const planDiagnostics = useMemo(
    () =>
      resolveStoryboardAudioPlanDiagnostics({
        meta,
        audioIntentions: activeIntentions,
        resolvedAudioPlan,
        isAudioDirectionStale,
      }),
    [meta, activeIntentions, resolvedAudioPlan, isAudioDirectionStale]
  );

  const musicDecisionDisplay = getMusicDecisionDisplay(planDiagnostics.musicDecision);
  const soundDesignDecisionDisplay = getSoundDesignDecisionDisplay(
    planDiagnostics.soundDesignDecision
  );

  const unresolvedCount = planDiagnostics.unresolvedCount;

  return (
    <div
      className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4"
      data-testid="storyboard-audio-section"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Soundtrack &amp; Audio Intentions ({activeIntentions.length})
            </h3>
            {isAudioDirectionStale && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300"
                data-testid="audio-direction-stale-badge"
              >
                audio_direction_stale
              </span>
            )}
            {!isAudioDirectionStale && unresolvedCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                {unresolvedCount} Unresolved (Will Omit Safely)
              </span>
            )}
            {hasUnsavedChanges && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Unsaved Audio Edits
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Creative sound plan organized by Music, Ambience, and Sound Effects. All optional layers may be left empty for narration-only playback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsLibraryModalOpen(true)}
            className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold transition cursor-pointer"
            data-testid="browse-audio-library-btn"
          >
            Browse Audio Library
          </button>
          {canEdit &&
            AUDIO_ASSET_TYPES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleOpenAdd(cat)}
                disabled={isSaving}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                data-testid={`add-audio-${cat}-btn`}
              >
                + {AUDIO_CATEGORY_LABELS[cat]}
              </button>
            ))}
        </div>
      </div>

      {/* Stale Video Bible Audio Direction Banner */}
      {isAudioDirectionStale && (
        <div
          className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-950 space-y-2"
          data-testid="audio-direction-stale-banner"
        >
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
            <div className="space-y-1">
              <p className="font-bold text-amber-950">
                Characters & World Audio Direction Changed — Audio Intentions Require Review or Regeneration
              </p>
              <p className="text-amber-900 leading-relaxed">
                Existing scenes, generated images, camera motion, and voiceover narration were preserved. The previous audio plan is marked stale (<code className="font-mono">audio_direction_stale</code>) and is no longer treated as current, so audio-only remixing/re-selection and stale downloads are blocked until AI audio planning is regenerated.
              </p>
              <p className="text-[11px] text-amber-800">
                Use <strong>Regenerate AI Audio Plan</strong> below to re-author audio intentions while keeping all visuals and narration intact (only <code className="font-mono">render</code> and <code className="font-mono">subtitles</code> will need to update afterward).
              </p>
            </div>
            {onRequestStoryboardRerun && (
              <button
                type="button"
                onClick={onRequestStoryboardRerun}
                className="shrink-0 px-3 py-1.5 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-900 font-semibold text-xs cursor-pointer"
                data-testid="explicit-storyboard-rerun-btn"
              >
                Full Storyboard Rerun...
              </button>
            )}
          </div>
        </div>
      )}

      {/* Canonical Audio Planning Decision & Diagnostic Summary */}
      {!isAudioDirectionStale && (
        <div
          className={`rounded-xl border p-3.5 text-xs space-y-2 ${planDiagnostics.panelClass}`}
          data-testid="storyboard-audio-plan-diagnostics"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${planDiagnostics.badgeClass}`}
                data-testid="audio-plan-outcome-badge"
              >
                {planDiagnostics.badgeLabel}
              </span>
              <span className="font-bold">{planDiagnostics.headline}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {musicDecisionDisplay && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${musicDecisionDisplay.badgeClass}`}
                  title={musicDecisionDisplay.description}
                  data-testid="audio-plan-music-decision-badge"
                >
                  Music: {musicDecisionDisplay.label}
                </span>
              )}
              {soundDesignDecisionDisplay && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${soundDesignDecisionDisplay.badgeClass}`}
                  title={soundDesignDecisionDisplay.description}
                  data-testid="audio-plan-sound-design-badge"
                >
                  Sound Design: {soundDesignDecisionDisplay.label}
                </span>
              )}
            </div>
          </div>

          <p className="text-[11px] leading-relaxed opacity-90">
            {planDiagnostics.explanation}
          </p>

          {planDiagnostics.hasDegradedFallback && (
            <div
              className="rounded-lg bg-white/80 border border-rose-200 p-2.5 text-[11px] text-rose-900 space-y-1"
              data-testid="audio-plan-degraded-fallback-notice"
            >
              {planDiagnostics.fallbackReason && (
                <p>
                  <strong className="font-semibold">Fallback reason:</strong>{" "}
                  {planDiagnostics.fallbackReason}
                </p>
              )}
              <p className="text-rose-800">
                Use <strong>Regenerate AI Audio Plan</strong> below to retry dedicated AI audio planning while keeping scenes, visual beats, images, and voiceover untouched.
              </p>
            </div>
          )}

          {hasUnsavedChanges && (
            <p className="text-[11px] font-medium text-indigo-800 bg-indigo-50/80 border border-indigo-200 rounded px-2.5 py-1.5">
              Unsaved intention edits are shown in draft cards below; save your edits or regenerate the AI audio plan to update server resolution and outcome diagnostics.
            </p>
          )}
        </div>
      )}

      {/* Validation Errors */}
      {draftValidationErrors.length > 0 && (
        <div
          className="rounded-lg bg-rose-50 border border-rose-300 p-3 text-xs text-rose-900 space-y-1"
          data-testid="storyboard-audio-validation-errors"
        >
          <p className="font-bold text-rose-950">
            Audio Plan Validation Errors ({draftValidationErrors.length}):
          </p>
          <ul className="list-disc list-inside space-y-0.5 text-[11px] font-mono">
            {draftValidationErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {saveError && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
          {saveError}
        </div>
      )}

      {/* Unsaved Audio Changes Action Bar */}
      {hasUnsavedChanges && (
        <div
          className="rounded-lg bg-indigo-50 border border-indigo-200 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
          data-testid="unsaved-audio-bar"
        >
          <span className="text-indigo-900 font-medium">
            You have unsaved audio intention changes. Saving preserves script, images, and voiceover while invalidating only render and subtitles (or use Save &amp; Regenerate Audio below).
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraftIntentions(null);
                setSaveError(null);
              }}
              disabled={isSaving}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={handleSaveIntentionsToBackend}
              disabled={isSaving || draftValidationErrors.length > 0}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              data-testid="save-audio-intentions-btn"
            >
              {isSaving ? "Saving..." : "Save Audio Intentions"}
            </button>
          </div>
        </div>
      )}

      {/* Empty Audio Plan State (Explicitly Distinguish Intentional Silence vs Missing Plan vs Empty) */}
      {activeIntentions.length === 0 &&
        (!resolvedAudioPlan || resolvedAudioPlan.items.length === 0) &&
        !isAudioDirectionStale && (
          <div
            className={`rounded-xl border border-dashed p-5 text-center space-y-1.5 ${
              planDiagnostics.isIntentionalSilence
                ? "border-indigo-300 bg-indigo-50/40"
                : planDiagnostics.isMissingPlan
                ? "border-amber-300 bg-amber-50/40"
                : "border-slate-300 bg-slate-50/70"
            }`}
            data-testid="empty-audio-plan"
          >
            {planDiagnostics.isIntentionalSilence ? (
              <>
                <p className="text-xs font-semibold text-indigo-900">
                  Intentional Narration-Only Audio Plan
                </p>
                <p className="text-[11px] text-indigo-800 max-w-md mx-auto">
                  This storyboard intentionally chose narration-only playback with zero background music, ambience, or sound effects.
                </p>
              </>
            ) : planDiagnostics.isMissingPlan ? (
              <>
                <p className="text-xs font-semibold text-amber-900">
                  Missing Audio Plan
                </p>
                <p className="text-[11px] text-amber-800 max-w-md mx-auto">
                  No resolved audio plan is attached to this storyboard yet. Run Regenerate AI Audio Plan or add intentions if a soundtrack is desired.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-slate-700">
                  No Audio Intentions Planned (Narration Only)
                </p>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  The resolved audio plan currently has 0 items and does not carry an intentional silence decision. Add intentions or regenerate AI audio planning to plan sound layers.
                </p>
              </>
            )}
          </div>
        )}

      {/* Categorized Intentions: Music / Ambience / Sound Effects */}
      <div className="space-y-4">
        {AUDIO_ASSET_TYPES.map((category) => {
          const items = grouped[category];
          return (
            <div key={category} className="space-y-2" data-testid={`audio-group-${category}`}>
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <span>{CATEGORY_ICONS[category]}</span>
                  <span>
                    {AUDIO_CATEGORY_LABELS[category]} ({items.length})
                  </span>
                </h4>
              </div>

              {items.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic pl-1">
                  No {AUDIO_CATEGORY_LABELS[category].toLowerCase()} intentions planned.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {items.map(({ intention, resolved }) => (
                    <AudioIntentionCard
                      key={intention.intention_id}
                      intention={intention}
                      resolved={resolved}
                      hydratedAsset={
                        resolved?.selected_asset_id
                          ? hydratedAssetsById[resolved.selected_asset_id]
                          : undefined
                      }
                      renderData={renderData}
                      isRenderStale={isRenderStale}
                      isAudioDirectionStale={isAudioDirectionStale}
                      canEdit={
                        canEdit &&
                        activeIntentions.some(
                          (it) => it.intention_id === intention.intention_id
                        )
                      }
                      onEdit={() => handleOpenEdit(intention)}
                      onRemove={() => handleRemove(intention.intention_id)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Quarantined Stale Resolved Plan Notice */}
      {isAudioDirectionStale && resolvedAudioPlan && resolvedAudioPlan.items.length > 0 && (
        <details className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 text-xs">
          <summary className="cursor-pointer font-semibold text-amber-900 select-none">
            Outdated Previous Audio Resolution ({resolvedAudioPlan.items.length} items — Stale, Not Current)
          </summary>
          <p className="text-[11px] text-amber-800 mt-1.5">
            This resolution snapshot predates the latest Characters & World audio direction edit and cannot be submitted for audio-only remixing.
          </p>
        </details>
      )}

      {/* Resolved Plan Diagnostics (when current) */}
      {!isAudioDirectionStale && resolvedAudioPlan && (
        <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Resolution Mode: <strong className="font-mono">{resolvedAudioPlan.resolution_mode}</strong>
            </span>
            <span>
              Auto Discovery:{" "}
              <strong className="font-mono">
                {resolvedAudioPlan.auto_discovery_enabled ? "enabled" : "disabled"}
              </strong>
            </span>
            {resolvedAudioPlan.resolved_at && (
              <span>
                Resolved:{" "}
                <strong className="font-mono">
                  {new Date(resolvedAudioPlan.resolved_at).toLocaleTimeString()}
                </strong>
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-500">
            Local verified library selection ·{" "}
            <Link
              href="/audio-library"
              className="text-indigo-600 hover:text-indigo-800 underline"
            >
              Open full library
            </Link>
          </span>
        </div>
      )}

      {/* Dedicated AI Audio Plan Regeneration + Audio-Only Remux Controls */}
      {videoId && (
        <div className="space-y-3">
          <AudioPlanRegenerateControls
            videoId={videoId}
            steps={steps}
            isAudioDirectionStale={isAudioDirectionStale}
            hasUnsavedIntentions={hasUnsavedChanges}
            onRegenerated={() => setDraftIntentions(null)}
          />
          <AudioRegenerationControls
            videoId={videoId}
            steps={steps}
            hasUnsavedIntentions={hasUnsavedChanges}
            draftIntentions={draftIntentions ?? undefined}
            isAudioDirectionStale={isAudioDirectionStale}
            isStoryboardInvalid={isStoryboardInvalid}
            hasValidationErrors={draftValidationErrors.length > 0}
            onRegenerated={(updatedVideo, mode) => {
              if (mode === "update_intentions") {
                setDraftIntentions(null);
              }
              onAudioRegenerated?.(updatedVideo, mode);
            }}
            onTriggerStandardRender={onTriggerStandardRender}
          />
        </div>
      )}

      {/* Read-Only Audio Library Browser Modal */}
      {isLibraryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setIsLibraryModalOpen(false)}
          data-testid="audio-library-modal"
        >
          <div
            className="w-full max-w-5xl bg-slate-50 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Audio Library Reference Browser
                </h3>
                <p className="text-[11px] text-slate-500">
                  Inspect verified and excluded local recordings (read-only; assets are selected server-side from your creative audio intentions).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/audio-library"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50"
                >
                  Open Full Page ↗
                </Link>
                <button
                  type="button"
                  onClick={() => setIsLibraryModalOpen(false)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 bg-white cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="p-4 overflow-y-auto">
              <AudioLibraryBrowser compact={true} pageSize={10} />
            </div>
          </div>
        </div>
      )}

      {/* Intention Add/Edit Modal */}
      {editorState && (
        <AudioIntentionEditorModal
          isOpen={true}
          mode={editorState.mode}
          initialIntention={editorState.intention}
          scenes={scenes}
          scriptNarration={scriptNarration}
          existingIntentions={activeIntentions}
          onClose={() => setEditorState(null)}
          onSave={handleSaveFromModal}
        />
      )}
    </div>
  );
}
