import type {
  AudioBus,
  AudioMixTelemetry,
  AudioOutcomeCode,
  AudioRemuxTelemetry,
  ExecutedAudioPlacement,
  ExecutedAudioTimeline,
  ResolvedAudioPlan,
} from "./types.ts";

export interface TimelineTrackPlacement {
  placement: ExecutedAudioPlacement;
  laneIndex: number;
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
  leftPercent: number;
  widthPercent: number;
}

export interface TimelineBusTrack {
  category: Exclude<AudioBus, "narration">;
  label: string;
  lanes: TimelineTrackPlacement[][];
  placementsCount: number;
}

export interface ExecutedTimelineModel {
  outputDurationSeconds: number;
  narrationDurationSeconds: number;
  narrationWidthPercent: number;
  outcomeCode: AudioOutcomeCode | null;
  outcomeSummary: string | null;
  isIntentionallyEmpty: boolean;
  isMissingAudioPlan: boolean;
  isUnresolvedOrOmittedEmpty: boolean;
  isNarrationOnlyFallback: boolean;
  tracks: TimelineBusTrack[];
  omittedPlacements: ExecutedAudioPlacement[];
  silencePlacements: ExecutedAudioPlacement[];
  mixedPlacements: ExecutedAudioPlacement[];
}

const BUS_TRACK_DEFS: Array<{
  category: Exclude<AudioBus, "narration">;
  label: string;
}> = [
  { category: "music", label: "Music" },
  { category: "ambience", label: "Ambience" },
  { category: "sfx", label: "Sound Effects" },
];

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

/**
 * Pack placements for a single track into horizontal lanes so overlapping
 * audio intervals render clearly side-by-side vertically without visual occlusion.
 */
export function assignPlacementLanes(
  placements: ExecutedAudioPlacement[],
  outputDurationSeconds: number
): TimelineTrackPlacement[][] {
  const safeTotal = outputDurationSeconds > 0 ? outputDurationSeconds : 1;
  const timed = placements
    .filter(
      (p) =>
        p.status === "mixed" &&
        typeof p.timeline_start_seconds === "number" &&
        Number.isFinite(p.timeline_start_seconds) &&
        typeof p.timeline_end_seconds === "number" &&
        Number.isFinite(p.timeline_end_seconds) &&
        p.timeline_end_seconds > p.timeline_start_seconds
    )
    .slice()
    .sort((a, b) => {
      const aStart = a.timeline_start_seconds ?? 0;
      const bStart = b.timeline_start_seconds ?? 0;
      if (aStart !== bStart) return aStart - bStart;
      return (a.timeline_end_seconds ?? 0) - (b.timeline_end_seconds ?? 0);
    });

  const lanes: TimelineTrackPlacement[][] = [];
  const laneEndTimes: number[] = [];

  for (const placement of timed) {
    const startSeconds = Math.max(0, placement.timeline_start_seconds ?? 0);
    const endSeconds = Math.min(safeTotal, placement.timeline_end_seconds ?? startSeconds);
    const durationSeconds = Math.max(0, endSeconds - startSeconds);
    const leftPercent = clampPercent((startSeconds / safeTotal) * 100);
    const rawWidth = clampPercent((durationSeconds / safeTotal) * 100);
    // Guarantee narrow transient SFX remain clickable while preserving exact start ratio
    const widthPercent = Math.max(rawWidth, 1.5);

    const item: TimelineTrackPlacement = {
      placement,
      laneIndex: 0,
      startSeconds,
      endSeconds,
      durationSeconds,
      leftPercent,
      widthPercent: Math.min(widthPercent, 100 - leftPercent),
    };

    let placed = false;
    for (let i = 0; i < lanes.length; i++) {
      if (startSeconds >= laneEndTimes[i] - 1e-4) {
        item.laneIndex = i;
        lanes[i].push(item);
        laneEndTimes[i] = Math.max(laneEndTimes[i], endSeconds);
        placed = true;
        break;
      }
    }

    if (!placed) {
      item.laneIndex = lanes.length;
      lanes.push([item]);
      laneEndTimes.push(endSeconds);
    }
  }

  return lanes;
}

/**
 * Convert raw backend ExecutedAudioTimeline into grouped track lanes, omitted
 * placements (never given fabricated coordinates), and narration span bounds.
 */
export function buildExecutedTimelineModel(
  timeline: ExecutedAudioTimeline
): ExecutedTimelineModel {
  const outputDurationSeconds = Math.max(
    0,
    Number.isFinite(timeline.output_video_duration_seconds)
      ? timeline.output_video_duration_seconds
      : 0
  );
  const narrationDurationSeconds = Math.max(
    0,
    Number.isFinite(timeline.narration_duration_seconds)
      ? timeline.narration_duration_seconds
      : 0
  );

  const safeTotal =
    outputDurationSeconds > 0
      ? outputDurationSeconds
      : narrationDurationSeconds > 0
      ? narrationDurationSeconds
      : 1;

  const narrationWidthPercent =
    narrationDurationSeconds > 0
      ? clampPercent((Math.min(narrationDurationSeconds, safeTotal) / safeTotal) * 100)
      : 0;

  const mixedPlacements = timeline.placements.filter((p) => p.status === "mixed");
  const allOmitted = timeline.placements.filter((p) => p.status === "omitted");
  const silencePlacements = allOmitted.filter(
    (p) => p.omission_reason_code === "intentionally_silent"
  );
  const omittedPlacements = allOmitted.filter(
    (p) => p.omission_reason_code !== "intentionally_silent"
  );

  const tracks: TimelineBusTrack[] = BUS_TRACK_DEFS.map(({ category, label }) => {
    const categoryPlacements = mixedPlacements.filter(
      (p) => (p.category ?? "sfx") === category
    );
    const lanes = assignPlacementLanes(categoryPlacements, safeTotal);
    return {
      category,
      label,
      lanes,
      placementsCount: categoryPlacements.length,
    };
  });

  const outcomeCode = timeline.outcome_code ?? null;
  const outcomeSummary =
    typeof timeline.outcome_summary === "string" && timeline.outcome_summary.trim()
      ? timeline.outcome_summary.trim()
      : null;

  const isNarrationOnlyFallback =
    outcomeCode === "mixing_failure_fallback" ||
    Boolean(timeline.fallback_used) ||
    timeline.status === "fallback_narration_only";

  const isIntentionallyEmpty =
    !isNarrationOnlyFallback &&
    (outcomeCode === "intentional_narration_only" ||
      timeline.status === "intentionally_silent");

  const isMissingAudioPlan =
    !isNarrationOnlyFallback &&
    !isIntentionallyEmpty &&
    (outcomeCode === "no_audio_plan" ||
      (timeline.status === "narration_only" &&
        timeline.planned_count === 0 &&
        mixedPlacements.length === 0));

  const isUnresolvedOrOmittedEmpty =
    !isNarrationOnlyFallback &&
    !isIntentionallyEmpty &&
    !isMissingAudioPlan &&
    mixedPlacements.length === 0 &&
    (outcomeCode === "unresolved_requested_audio" ||
      outcomeCode === "timeline_or_processing_omitted" ||
      timeline.planned_count > 0);

  return {
    outputDurationSeconds: safeTotal,
    narrationDurationSeconds,
    narrationWidthPercent,
    outcomeCode,
    outcomeSummary,
    isIntentionallyEmpty,
    isMissingAudioPlan,
    isUnresolvedOrOmittedEmpty,
    isNarrationOnlyFallback,
    tracks,
    omittedPlacements,
    silencePlacements,
    mixedPlacements,
  };
}

/**
 * Extract unique sorted asset IDs resolved in the storyboard audio plan for
 * batch hydration via GET /audio-library/assets?ids=...
 */
export function collectUniqueResolvedAssetIds(
  resolvedPlan?: ResolvedAudioPlan | null
): string[] {
  if (!resolvedPlan?.items?.length) return [];
  const unique = new Set<string>();
  for (const item of resolvedPlan.items) {
    if (item.status === "resolved" && item.selected_asset_id) {
      const trimmed = item.selected_asset_id.trim();
      if (trimmed) unique.add(trimmed);
    }
  }
  return Array.from(unique).sort();
}

/**
 * Check whether encoded AAC peak exceeded configured safety ceiling.
 */
export function isAacPeakOvershoot(
  audioRemux?: AudioRemuxTelemetry | null,
  audioMix?: AudioMixTelemetry | null
): {
  exceeded: boolean;
  overshootDb: number | null;
  encodedPeakDbtp: number | null;
} {
  const encodedPeak = audioMix?.final_encoded_measurements?.true_peak_dbtp ?? null;
  if (audioRemux?.aac_peak_within_ceiling === false) {
    const overshoot =
      typeof audioRemux.aac_remaining_overshoot_db === "number" &&
      Number.isFinite(audioRemux.aac_remaining_overshoot_db)
        ? audioRemux.aac_remaining_overshoot_db
        : encodedPeak !== null
        ? Math.max(0, encodedPeak - -1.0)
        : null;
    return { exceeded: true, overshootDb: overshoot, encodedPeakDbtp: encodedPeak };
  }
  if (encodedPeak !== null && Number.isFinite(encodedPeak) && encodedPeak > -1.0) {
    return {
      exceeded: true,
      overshootDb: Number((encodedPeak - -1.0).toFixed(2)),
      encodedPeakDbtp: encodedPeak,
    };
  }
  return { exceeded: false, overshootDb: null, encodedPeakDbtp: encodedPeak };
}
