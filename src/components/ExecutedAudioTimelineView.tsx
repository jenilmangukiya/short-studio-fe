"use client";

import { useMemo, useState } from "react";
import type {
  AudioBus,
  ExecutedAudioPlacement,
  ExecutedAudioTimeline,
} from "@/lib/types";
import { buildExecutedTimelineModel } from "@/lib/audio-timeline";

interface ExecutedAudioTimelineViewProps {
  timeline?: ExecutedAudioTimeline | null;
  assetNamesById?: Record<string, string>;
  isStale?: boolean;
  staleReason?: string;
}

const TRACK_COLORS: Record<
  Exclude<AudioBus, "narration">,
  {
    bar: string;
    selectedBar: string;
    badge: string;
  }
> = {
  music: {
    bar: "bg-indigo-500/85 hover:bg-indigo-600 text-white border-indigo-700/40",
    selectedBar: "bg-indigo-700 text-white ring-2 ring-indigo-300 border-indigo-900",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  ambience: {
    bar: "bg-teal-500/85 hover:bg-teal-600 text-white border-teal-700/40",
    selectedBar: "bg-teal-700 text-white ring-2 ring-teal-300 border-teal-900",
    badge: "bg-teal-50 text-teal-700 border-teal-200",
  },
  sfx: {
    bar: "bg-amber-500/90 hover:bg-amber-600 text-slate-950 border-amber-700/40",
    selectedBar: "bg-amber-600 text-white ring-2 ring-amber-300 border-amber-900",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
};

function formatSec(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return `${val.toFixed(2)}s`;
}

export function ExecutedAudioTimelineView({
  timeline,
  assetNamesById,
  isStale = false,
  staleReason,
}: ExecutedAudioTimelineViewProps) {
  const [selectedPlacementId, setSelectedPlacementId] = useState<string | null>(null);
  const [showTechnicalGain, setShowTechnicalGain] = useState(false);

  const model = useMemo(
    () => (timeline ? buildExecutedTimelineModel(timeline) : null),
    [timeline]
  );

  if (!timeline || !model) {
    return null;
  }

  // Explicitly refuse to present outdated execution as the current soundtrack
  if (isStale) {
    return (
      <div
        className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-xs text-amber-950 space-y-1.5"
        data-testid="executed-audio-timeline-stale"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold">
            Executed Soundtrack Timeline Outdated (Stale)
          </span>
          <span className="font-mono text-[10px] text-amber-800">
            Previous mix snapshots withheld from current display
          </span>
        </div>
        <p className="text-[11px] text-amber-900 leading-relaxed">
          {staleReason ||
            "Audio direction, storyboard audio intentions, narration, or timing changed since the last render. Regenerate or remix audio to inspect the current executed soundtrack timeline."}
        </p>
      </div>
    );
  }

  const allPlacements = timeline.placements || [];
  const selectedPlacement: ExecutedAudioPlacement | null =
    allPlacements.find((p) => p.placement_id === selectedPlacementId) ?? null;

  const getAssetDisplayName = (placement: ExecutedAudioPlacement): string => {
    const resolvedName = placement.asset_id
      ? assetNamesById?.[placement.asset_id]
      : undefined;
    if (resolvedName) return resolvedName;
    return placement.asset_id || placement.intention_id;
  };

  const totalSec = model.outputDurationSeconds;
  const tickMarks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    label: `${(ratio * totalSec).toFixed(1)}s`,
  }));

  return (
    <div
      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
      data-testid="executed-audio-timeline"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="text-xs font-bold text-slate-900">
            Executed Audio Timeline ({formatSec(totalSec)} total)
          </h5>
          <p className="text-[11px] text-slate-500">
            Read-only representation of placements actually mixed by FFmpeg (
            {timeline.mixed_count} mixed placement
            {timeline.mixed_count === 1 ? "" : "s"}
            {timeline.omitted_count > 0
              ? `, ${timeline.omitted_count} omitted`
              : ""}
            ). Click any placement bar to inspect source trim, loop, and timing details.
          </p>
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none bg-white border border-slate-200 px-2.5 py-1 rounded-lg">
          <input
            type="checkbox"
            checked={showTechnicalGain}
            onChange={(e) => setShowTechnicalGain(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>Show technical gain</span>
        </label>
      </div>

      {/* Honest Outcome-Aware Timeline Banners (Never Conflate Silence vs Missing Plan vs Unresolved) */}
      {model.isNarrationOnlyFallback && (
        <div
          className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-900"
          data-testid="timeline-narration-fallback-notice"
        >
          <strong>Mixing Failure Fallback (Narration-Only):</strong>{" "}
          {timeline.fallback_reason ||
            model.outcomeSummary ||
            "Mixing fell back to raw narration without background music, ambience, or sound effects."}
        </div>
      )}

      {model.isIntentionallyEmpty && (
        <div
          className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-2.5 text-[11px] text-indigo-900"
          data-testid="timeline-intentionally-empty-notice"
        >
          <strong>Intentional Narration-Only Soundtrack:</strong>{" "}
          {model.outcomeSummary ||
            "No background music, ambience, or sound effects were intended for this video."}
        </div>
      )}

      {model.isMissingAudioPlan && (
        <div
          className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700"
          data-testid="timeline-missing-plan-notice"
        >
          <strong>No Audio Plan Provided:</strong>{" "}
          {model.outcomeSummary ||
            "This render received 0 audio intentions and no resolved audio plan (distinct from intentional silence)."}
        </div>
      )}

      {model.isUnresolvedOrOmittedEmpty && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-950"
          data-testid="timeline-unresolved-empty-notice"
        >
          <strong>Requested Soundtrack Not Mixed (Narration-Only Video):</strong>{" "}
          {model.outcomeSummary ||
            "Optional audio was planned, but all cues were unresolved or omitted before mixing (not intentional silence)."}
        </div>
      )}

      {/* Time Ruler */}
      <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2.5">
        <div className="grid grid-cols-[100px_1fr] sm:grid-cols-[120px_1fr] items-center gap-3 text-[10px] font-mono text-slate-400">
          <span className="uppercase font-sans font-bold tracking-wider text-slate-500">
            Track
          </span>
          <div className="relative h-4 border-b border-slate-200">
            {tickMarks.map((tick) => (
              <span
                key={tick.ratio}
                className={`absolute top-0 ${
                  tick.ratio === 1
                    ? "-translate-x-full"
                    : tick.ratio > 0
                    ? "-translate-x-1/2"
                    : ""
                }`}
                style={{ left: `${tick.ratio * 100}%` }}
              >
                {tick.label}
              </span>
            ))}
          </div>
        </div>

        {/* 1. Narration Track (Total Duration Span Only — No Fabricated Speech/Waveforms) */}
        <div
          className="grid grid-cols-[100px_1fr] sm:grid-cols-[120px_1fr] items-center gap-3"
          data-testid="timeline-track-narration"
        >
          <div className="text-[11px] font-semibold text-slate-800">
            Narration
            <span className="block text-[9px] font-normal text-slate-400">
              {formatSec(model.narrationDurationSeconds)}
            </span>
          </div>
          <div className="relative h-7 rounded bg-slate-100 border border-slate-200/80 overflow-hidden">
            {model.narrationDurationSeconds > 0 ? (
              <div
                className="absolute top-0.5 bottom-0.5 left-0 rounded bg-slate-700/85 text-white px-2 flex items-center text-[10px] font-medium truncate"
                style={{ width: `${model.narrationWidthPercent}%` }}
                title={`Total narration span: 0.00s – ${formatSec(model.narrationDurationSeconds)} (aggregate duration only; speech segments are not fabricated)`}
              >
                Narration span ({formatSec(model.narrationDurationSeconds)})
              </div>
            ) : (
              <div className="h-full flex items-center px-2 text-[10px] text-slate-400 italic">
                No narration duration reported
              </div>
            )}
          </div>
        </div>

        {/* 2, 3, 4. Music, Ambience, Sound Effects Tracks */}
        {model.tracks.map((track) => {
          const colors = TRACK_COLORS[track.category];
          return (
            <div
              key={track.category}
              className="grid grid-cols-[100px_1fr] sm:grid-cols-[120px_1fr] items-start gap-3"
              data-testid={`timeline-track-${track.category}`}
            >
              <div className="text-[11px] font-semibold text-slate-800 pt-1">
                {track.label}
                <span className="block text-[9px] font-normal text-slate-400">
                  {track.placementsCount} mixed
                </span>
              </div>

              <div className="space-y-1">
                {track.lanes.length === 0 ? (
                  <div className="h-7 rounded bg-slate-50 border border-dashed border-slate-200 flex items-center px-2.5 text-[10px] text-slate-400">
                    None mixed
                  </div>
                ) : (
                  track.lanes.map((lane, laneIdx) => (
                    <div
                      key={laneIdx}
                      className="relative h-7 rounded bg-slate-100/80 border border-slate-200/70"
                    >
                      {lane.map((item) => {
                        const { placement } = item;
                        const isSelected =
                          selectedPlacementId === placement.placement_id;
                        const displayName = getAssetDisplayName(placement);
                        const occTag =
                          placement.occurrence_index !== null &&
                          placement.occurrence_index !== undefined &&
                          placement.occurrence_index > 1
                            ? ` (#${placement.occurrence_index})`
                            : "";
                        const gainTag =
                          showTechnicalGain &&
                          placement.applied_gain_db !== null &&
                          placement.applied_gain_db !== undefined
                            ? ` · ${placement.applied_gain_db > 0 ? "+" : ""}${placement.applied_gain_db.toFixed(1)}dB`
                            : "";

                        return (
                          <button
                            key={placement.placement_id}
                            type="button"
                            onClick={() =>
                              setSelectedPlacementId(
                                isSelected ? null : placement.placement_id
                              )
                            }
                            className={`absolute top-0.5 bottom-0.5 rounded border px-1.5 text-[10px] font-medium truncate text-left transition cursor-pointer ${
                              isSelected ? colors.selectedBar : colors.bar
                            }`}
                            style={{
                              left: `${item.leftPercent}%`,
                              width: `${item.widthPercent}%`,
                            }}
                            title={`${displayName}${occTag} (${formatSec(item.startSeconds)}–${formatSec(item.endSeconds)})`}
                            data-testid={`timeline-placement-${placement.placement_id}`}
                          >
                            {displayName}
                            {occTag}
                            {placement.loop_applied ? " ↻" : ""}
                            {gainTag}
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Placement Metadata Inspector */}
      {selectedPlacement && (
        <div
          className="rounded-lg border border-indigo-200 bg-white p-3.5 text-xs space-y-2 shadow-xs"
          data-testid="timeline-placement-inspector"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-900">
                  {getAssetDisplayName(selectedPlacement)}
                </span>
                {selectedPlacement.category &&
                  selectedPlacement.category !== "narration" && (
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                        TRACK_COLORS[selectedPlacement.category].badge
                      }`}
                    >
                      {selectedPlacement.category}
                    </span>
                  )}
                {selectedPlacement.occurrence_index !== null &&
                  selectedPlacement.occurrence_index !== undefined && (
                    <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                      Occurrence #{selectedPlacement.occurrence_index}
                    </span>
                  )}
                {selectedPlacement.prominence && (
                  <span className="text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                    {selectedPlacement.prominence}
                  </span>
                )}
              </div>
              <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                placement_id: {selectedPlacement.placement_id} • intention_id:{" "}
                {selectedPlacement.intention_id}
                {selectedPlacement.asset_id
                  ? ` • asset_id: ${selectedPlacement.asset_id}`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlacementId(null)}
              className="text-[11px] text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded border border-slate-200 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-50 rounded-lg p-2.5 border border-slate-200/80">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Timeline Window
              </span>
              <span className="font-mono text-slate-800">
                {formatSec(selectedPlacement.timeline_start_seconds)} –{" "}
                {formatSec(selectedPlacement.timeline_end_seconds)}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Mixed Duration
              </span>
              <span className="font-mono text-slate-800">
                {selectedPlacement.timeline_start_seconds !== null &&
                selectedPlacement.timeline_start_seconds !== undefined &&
                selectedPlacement.timeline_end_seconds !== null &&
                selectedPlacement.timeline_end_seconds !== undefined
                  ? formatSec(
                      selectedPlacement.timeline_end_seconds -
                        selectedPlacement.timeline_start_seconds
                    )
                  : "—"}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Source Trim
              </span>
              <span className="font-mono text-slate-800">
                {formatSec(selectedPlacement.source_start_seconds)} –{" "}
                {formatSec(selectedPlacement.source_end_seconds)}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Looping
              </span>
              <span className="text-slate-800">
                {selectedPlacement.loop_applied
                  ? `Looped (${selectedPlacement.loop_cycles} cycle${
                      selectedPlacement.loop_cycles === 1 ? "" : "s"
                    }${selectedPlacement.loop_verified ? ", verified" : ""})`
                  : "No loop"}
              </span>
            </div>
          </div>

          {showTechnicalGain && (
            <div className="text-[11px] font-mono text-slate-600 bg-slate-50 rounded p-2 border border-slate-200">
              Applied clip gain:{" "}
              {selectedPlacement.applied_gain_db !== null &&
              selectedPlacement.applied_gain_db !== undefined
                ? `${selectedPlacement.applied_gain_db > 0 ? "+" : ""}${selectedPlacement.applied_gain_db.toFixed(2)} dB`
                : "—"}{" "}
              • Playback behavior: {selectedPlacement.playback_behavior || "—"}
            </div>
          )}
        </div>
      )}

      {/* Non-Silence Omitted Placements Listed Separately (Never Assigned Fabricated Positions) */}
      {model.omittedPlacements.length > 0 && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-1.5 text-xs"
          data-testid="timeline-omitted-placements"
        >
          <span className="font-bold text-amber-950 block">
            Omitted Cues Not Placed on Timeline ({model.omittedPlacements.length})
          </span>
          <p className="text-[10px] text-amber-800">
            These intentions or occurrences did not enter the final mix (due to unresolved assets or anchor/processing safety boundaries) and therefore have no timeline coordinates.
          </p>
          <ul className="space-y-1 text-[11px] text-amber-950">
            {model.omittedPlacements.map((om) => (
              <li
                key={om.placement_id}
                className="flex flex-wrap items-baseline gap-1.5 bg-white/70 rounded px-2 py-1 border border-amber-200/70"
              >
                <span className="font-semibold">
                  {getAssetDisplayName(om)}
                </span>
                <span className="font-mono text-[10px] text-slate-600">
                  ({om.intention_id}
                  {om.occurrence_index ? ` #${om.occurrence_index}` : ""})
                </span>
                {om.omission_reason_code && (
                  <span className="font-mono text-[10px] bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded">
                    {om.omission_reason_code}
                  </span>
                )}
                <span>{om.omission_reason || "Omitted during mix"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Honest Representation for Explicit Silence Intentions (Never Shown as Executed Mute Windows) */}
      {model.silencePlacements.length > 0 && (
        <div
          className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-1 text-xs"
          data-testid="timeline-silence-cues"
        >
          <span className="font-bold text-indigo-950 block">
            Intentional Silence Intentions ({model.silencePlacements.length})
          </span>
          <p className="text-[10px] text-indigo-800">
            Silence intentions specify adding no audio clip for that cue; they do not mute or automate overlapping continuous music or ambience layers.
          </p>
          <ul className="space-y-1 text-[11px] text-indigo-950">
            {model.silencePlacements.map((sc) => (
              <li
                key={sc.placement_id}
                className="bg-white/80 rounded px-2 py-1 border border-indigo-200/70 font-mono text-[10px]"
              >
                {sc.intention_id}: {sc.omission_reason || "Intentional silence (no clip mixed)"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
