import type {
  AudioAssetType,
  AudioDirection,
  AudioEnergy,
  AudioIntention,
  AudioMixStatus,
  AudioMixTelemetry,
  AudioMusicDecision,
  AudioOutcomeCode,
  AudioPlanOutcome,
  AudioPlaybackIntent,
  AudioProminence,
  AudioRegenerationMode,
  AudioSoundDesignDecision,
  AudioTimingAnchor,
  ClipGainDecision,
  DurationMode,
  ExecutedAudioTimeline,
  MusicCueDirection,
  PlaybackBehavior,
  ProcessingOmission,
  RenderData,
  RenderMeta,
  ResolutionStatus,
  ResolvedAudioItem,
  ResolvedAudioPlan,
  StepOut,
  StoryboardMeta,
  StoryboardScene,
  SubtitleData,
  SubtitleMeta,
  TimingAnchorKind,
} from "./types.ts";

// ============================================================================
// Canonical Audio Constants & Type Guards
// ============================================================================

export const AUDIO_ASSET_TYPES = ["music", "ambience", "sfx"] as const satisfies readonly AudioAssetType[];
export const AUDIO_ENERGIES = ["low", "medium", "high"] as const satisfies readonly AudioEnergy[];
export const AUDIO_PROMINENCES = ["background", "subtle", "moderate", "featured"] as const satisfies readonly AudioProminence[];

export const TIMING_ANCHOR_KINDS = [
  "entire_video",
  "narrative_section",
  "scene_start",
  "scene_duration",
  "beat_start",
  "beat_duration",
  "narration_phrase",
] as const satisfies readonly TimingAnchorKind[];

export const PLAYBACK_BEHAVIORS = [
  "one_shot",
  "partial_excerpt",
  "continuous",
  "loop_or_extend",
  "repeated_events",
  "silence",
] as const satisfies readonly PlaybackBehavior[];

export const DURATION_MODES = [
  "natural",
  "match_anchor",
  "bounded_seconds",
] as const satisfies readonly DurationMode[];

export const RESOLUTION_STATUSES = [
  "resolved",
  "unresolved_no_match",
  "unresolved_context_incompatible",
  "unresolved_no_verified_region",
  "unresolved_asset_unavailable",
  "omitted_silence",
] as const satisfies readonly ResolutionStatus[];

export const AUDIO_REGENERATION_MODES = [
  "remix",
  "re_resolve",
  "update_intentions",
] as const satisfies readonly AudioRegenerationMode[];

export const AUDIO_MUSIC_DECISIONS = [
  "use_video_bible_music",
  "custom_music",
  "omit_music",
] as const satisfies readonly AudioMusicDecision[];

export const AUDIO_SOUND_DESIGN_DECISIONS = [
  "planned_cues",
  "music_only",
  "intentional_silence",
] as const satisfies readonly AudioSoundDesignDecision[];

export const AUDIO_PLAN_OUTCOMES = [
  "planned",
  "intentional_silence",
  "music_only",
  "degraded_fallback",
] as const satisfies readonly AudioPlanOutcome[];

export const AUDIO_OUTCOME_CODES = [
  "mixed_soundtrack",
  "partial_audio_resolution",
  "intentional_narration_only",
  "no_audio_plan",
  "unresolved_requested_audio",
  "timeline_or_processing_omitted",
  "mixing_failure_fallback",
] as const satisfies readonly AudioOutcomeCode[];

export function isValidAudioAssetType(v: unknown): v is AudioAssetType {
  return typeof v === "string" && (AUDIO_ASSET_TYPES as readonly string[]).includes(v);
}

export function isValidAudioEnergy(v: unknown): v is AudioEnergy {
  return typeof v === "string" && (AUDIO_ENERGIES as readonly string[]).includes(v);
}

export function isValidAudioProminence(v: unknown): v is AudioProminence {
  return typeof v === "string" && (AUDIO_PROMINENCES as readonly string[]).includes(v);
}

export function isValidTimingAnchorKind(v: unknown): v is TimingAnchorKind {
  return typeof v === "string" && (TIMING_ANCHOR_KINDS as readonly string[]).includes(v);
}

export function isValidPlaybackBehavior(v: unknown): v is PlaybackBehavior {
  return typeof v === "string" && (PLAYBACK_BEHAVIORS as readonly string[]).includes(v);
}

export function isValidDurationMode(v: unknown): v is DurationMode {
  return typeof v === "string" && (DURATION_MODES as readonly string[]).includes(v);
}

export function isValidResolutionStatus(v: unknown): v is ResolutionStatus {
  return typeof v === "string" && (RESOLUTION_STATUSES as readonly string[]).includes(v);
}

export function isValidAudioMusicDecision(v: unknown): v is AudioMusicDecision {
  return typeof v === "string" && (AUDIO_MUSIC_DECISIONS as readonly string[]).includes(v);
}

export function isValidAudioSoundDesignDecision(v: unknown): v is AudioSoundDesignDecision {
  return typeof v === "string" && (AUDIO_SOUND_DESIGN_DECISIONS as readonly string[]).includes(v);
}

export function isValidAudioPlanOutcome(v: unknown): v is AudioPlanOutcome {
  return typeof v === "string" && (AUDIO_PLAN_OUTCOMES as readonly string[]).includes(v);
}

export function isValidAudioOutcomeCode(v: unknown): v is AudioOutcomeCode {
  return typeof v === "string" && (AUDIO_OUTCOME_CODES as readonly string[]).includes(v);
}

// ============================================================================
// Labels & Formatting Helpers
// ============================================================================

export const AUDIO_CATEGORY_LABELS: Record<AudioAssetType, string> = {
  music: "Music",
  ambience: "Ambience",
  sfx: "Sound Effects",
};

export const AUDIO_ENERGY_LABELS: Record<AudioEnergy, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const AUDIO_PROMINENCE_LABELS: Record<AudioProminence, string> = {
  background: "Background (Very Quiet)",
  subtle: "Subtle (Supportive)",
  moderate: "Moderate (Noticeable)",
  featured: "Featured (Foreground Accent)",
};

export const TIMING_ANCHOR_LABELS: Record<TimingAnchorKind, string> = {
  entire_video: "Entire Video",
  narrative_section: "Scene Range (Narrative Section)",
  scene_start: "Scene Start",
  scene_duration: "Full Scene Duration",
  beat_start: "Visual Beat Start",
  beat_duration: "Full Visual Beat Duration",
  narration_phrase: "Spoken Narration Phrase",
};

export const PLAYBACK_BEHAVIOR_LABELS: Record<PlaybackBehavior, string> = {
  one_shot: "One-Shot (Full Transient & Decay)",
  partial_excerpt: "Partial Excerpt",
  continuous: "Continuous Bed",
  loop_or_extend: "Loop or Extend",
  repeated_events: "Repeated Discrete Events",
  silence: "Intentional Silence",
};

export const DURATION_MODE_LABELS: Record<DurationMode, string> = {
  natural: "Natural Source Length",
  match_anchor: "Match Anchor Span",
  bounded_seconds: "Bounded Max Duration",
};

export const AUDIO_REGENERATION_MODE_INFO: Record<
  AudioRegenerationMode,
  { label: string; description: string }
> = {
  remix: {
    label: "Remix Audio",
    description:
      "Re-mixes the current resolved soundtrack with updated loudness, ducking, and limiting, then losslessly remuxes the video without re-rendering frames or changing selected assets.",
  },
  re_resolve: {
    label: "Re-select Audio Assets",
    description:
      "Re-evaluates the verified local audio library for every intention (may select the same asset if it remains the best match) and losslessly remuxes the video.",
  },
  update_intentions: {
    label: "Save & Regenerate Audio",
    description:
      "Saves your edited audio intentions, resolves matching assets on the server, mixes the soundtrack, and losslessly remuxes the video without re-rendering frames.",
  },
};

export function getAudioCategoryLabel(cat: AudioAssetType | string): string {
  return AUDIO_CATEGORY_LABELS[cat as AudioAssetType] || String(cat);
}

export function getPlaybackBehaviorLabel(behavior: PlaybackBehavior | string): string {
  return PLAYBACK_BEHAVIOR_LABELS[behavior as PlaybackBehavior] || String(behavior);
}

export function getDurationModeLabel(mode: DurationMode | string): string {
  return DURATION_MODE_LABELS[mode as DurationMode] || String(mode);
}

export function getProminenceLabel(prominence: AudioProminence | string): string {
  return AUDIO_PROMINENCE_LABELS[prominence as AudioProminence] || String(prominence);
}

export function getResolutionStatusDisplay(status: ResolutionStatus | string): {
  label: string;
  badgeClass: string;
  isResolved: boolean;
  isOmittedSilence: boolean;
  isUnresolved: boolean;
} {
  switch (status) {
    case "resolved":
      return {
        label: "Resolved",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        isResolved: true,
        isOmittedSilence: false,
        isUnresolved: false,
      };
    case "omitted_silence":
      return {
        label: "Intentional Silence",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
        isResolved: false,
        isOmittedSilence: true,
        isUnresolved: false,
      };
    case "unresolved_context_incompatible":
      return {
        label: "Unresolved (Context Incompatible)",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-300",
        isResolved: false,
        isOmittedSilence: false,
        isUnresolved: true,
      };
    case "unresolved_no_verified_region":
      return {
        label: "Unresolved (No Verified Region)",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-300",
        isResolved: false,
        isOmittedSilence: false,
        isUnresolved: true,
      };
    case "unresolved_asset_unavailable":
      return {
        label: "Unresolved (Asset Unavailable)",
        badgeClass: "bg-rose-50 text-rose-800 border-rose-300",
        isResolved: false,
        isOmittedSilence: false,
        isUnresolved: true,
      };
    case "unresolved_no_match":
    default:
      return {
        label: status === "unresolved_no_match" ? "Unresolved (No Match)" : String(status),
        badgeClass: "bg-amber-50 text-amber-800 border-amber-300",
        isResolved: false,
        isOmittedSilence: false,
        isUnresolved: true,
      };
  }
}

export function getMixStatusDisplay(status: AudioMixStatus | string): {
  label: string;
  badgeClass: string;
  isFallback: boolean;
  isMixed: boolean;
} {
  switch (status) {
    case "mixed":
      return {
        label: "Multi-Bus Soundtrack Mixed",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        isFallback: false,
        isMixed: true,
      };
    case "intentionally_silent":
      return {
        label: "Intentional Silence (Narration Only)",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
        isFallback: false,
        isMixed: false,
      };
    case "fallback_narration_only":
      return {
        label: "Narration-Only Fallback (Mix Failed)",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-300",
        isFallback: true,
        isMixed: false,
      };
    case "narration_only":
    default:
      return {
        label: "Narration Only",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
        isFallback: false,
        isMixed: false,
      };
  }
}

export function getMusicDecisionDisplay(
  decision?: AudioMusicDecision | string | null
): {
  label: string;
  description: string;
  badgeClass: string;
} | null {
  if (!decision) return null;
  switch (decision) {
    case "use_video_bible_music":
      return {
        label: "Use Characters & World Music",
        description: "Background music cue(s) promoted from Characters & World musical direction.",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
      };
    case "custom_music":
      return {
        label: "Custom Music",
        description: "Custom music intention(s) authored specifically for this storyboard.",
        badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
      };
    case "omit_music":
      return {
        label: "Omit Music",
        description: "Music explicitly omitted for this storyboard (Characters & World music suppressed).",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
      };
    default:
      return null;
  }
}

export function getSoundDesignDecisionDisplay(
  decision?: AudioSoundDesignDecision | string | null
): {
  label: string;
  description: string;
  badgeClass: string;
} | null {
  if (!decision) return null;
  switch (decision) {
    case "planned_cues":
      return {
        label: "Planned Sound Cues",
        description: "Includes targeted ambience, SFX, and/or music layers.",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "music_only":
      return {
        label: "Music-Only Soundtrack",
        description: "Background music only; environmental ambience and spot SFX omitted.",
        badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      };
    case "intentional_silence":
      return {
        label: "Intentional Narration-Only Silence",
        description: "Intentionally narration-only with zero music, ambience, or SFX.",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
      };
    default:
      return null;
  }
}

export type StoryboardAudioPlanStateKind =
  | "stale_direction"
  | "missing_plan"
  | "degraded_fallback"
  | "intentional_narration_only"
  | "music_only"
  | "unresolved_requested"
  | "planned_with_unresolved"
  | "planned"
  | "empty_unclassified";

export interface StoryboardAudioPlanDiagnostics {
  stateKind: StoryboardAudioPlanStateKind;
  headline: string;
  explanation: string;
  badgeLabel: string;
  badgeClass: string;
  panelClass: string;
  hasDegradedFallback: boolean;
  fallbackReason: string | null;
  isIntentionalSilence: boolean;
  isMissingPlan: boolean;
  isMusicOnly: boolean;
  isExplicitMusicOmitted: boolean;
  musicDecision: AudioMusicDecision | null;
  soundDesignDecision: AudioSoundDesignDecision | null;
  rawOutcome: AudioPlanOutcome | null;
  plannedCount: number;
  resolvedCount: number;
  unresolvedCount: number;
  omittedSilenceCount: number;
}

export function resolveStoryboardAudioPlanDiagnostics(params: {
  meta?: StoryboardMeta | Record<string, unknown> | null;
  audioIntentions: AudioIntention[];
  resolvedAudioPlan?: ResolvedAudioPlan | null;
  isAudioDirectionStale?: boolean;
}): StoryboardAudioPlanDiagnostics {
  const { meta, audioIntentions, resolvedAudioPlan, isAudioDirectionStale = false } = params;
  const m = (meta ?? {}) as Record<string, unknown>;

  const rawOutcome = isValidAudioPlanOutcome(m.audio_plan_outcome) ? m.audio_plan_outcome : null;
  const musicDecision = isValidAudioMusicDecision(m.audio_plan_music_decision)
    ? m.audio_plan_music_decision
    : null;
  const soundDesignDecision = isValidAudioSoundDesignDecision(m.audio_plan_sound_design_decision)
    ? m.audio_plan_sound_design_decision
    : null;
  const fallbackReason =
    typeof m.audio_plan_fallback_reason === "string" && m.audio_plan_fallback_reason.trim()
      ? m.audio_plan_fallback_reason.trim()
      : null;

  const items = resolvedAudioPlan?.items ?? [];
  const plannedCount = Math.max(audioIntentions.length, items.length);
  const resolvedCount = items.filter((it) => it.status === "resolved").length;
  const unresolvedCount = items.filter((it) => it.status.startsWith("unresolved_")).length;
  const omittedSilenceCount = items.filter((it) => it.status === "omitted_silence").length;

  const hasDegradedFallback = rawOutcome === "degraded_fallback";
  const allItemsSilence = items.length > 0 && omittedSilenceCount === items.length;
  const isIntentionalSilence =
    !isAudioDirectionStale &&
    !hasDegradedFallback &&
    unresolvedCount === 0 &&
    resolvedCount === 0 &&
    (Boolean(resolvedAudioPlan?.intentional_silence) ||
      allItemsSilence ||
      (rawOutcome === "intentional_silence" && audioIntentions.length === 0));

  const isExplicitMusicOmitted = musicDecision === "omit_music";
  const isMusicOnly =
    !isAudioDirectionStale &&
    !isIntentionalSilence &&
    (rawOutcome === "music_only" || soundDesignDecision === "music_only");
  const isMissingPlan = !isAudioDirectionStale && !resolvedAudioPlan;

  if (isAudioDirectionStale) {
    return {
      stateKind: "stale_direction",
      headline: "Characters & World Audio Direction Changed — Audio Plan Outdated",
      explanation:
        "Existing scenes, images, motion, and voiceover are preserved, but previous audio intentions are stale until regenerated.",
      badgeLabel: "Stale Audio Direction",
      badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
      panelClass: "border-amber-300 bg-amber-50/70 text-amber-950",
      hasDegradedFallback,
      fallbackReason,
      isIntentionalSilence: false,
      isMissingPlan: false,
      isMusicOnly: false,
      isExplicitMusicOmitted,
      musicDecision,
      soundDesignDecision,
      rawOutcome,
      plannedCount,
      resolvedCount: 0,
      unresolvedCount: 0,
      omittedSilenceCount: 0,
    };
  }

  if (hasDegradedFallback) {
    return {
      stateKind: "degraded_fallback",
      headline: "Degraded Audio Planning Fallback Active",
      explanation:
        resolvedCount > 0
          ? "Automatic storyboard audio planning fell back after an AI planning error and promoted fallback music cues. Visual storyboard scenes, beats, and motion remain valid."
          : "Automatic storyboard audio planning fell back after an AI planning error, leaving this video without full custom sound design.",
      badgeLabel: "Degraded Planning Fallback",
      badgeClass: "bg-rose-100 text-rose-900 border-rose-300",
      panelClass: "border-rose-300 bg-rose-50/80 text-rose-950",
      hasDegradedFallback: true,
      fallbackReason,
      isIntentionalSilence: false,
      isMissingPlan,
      isMusicOnly: false,
      isExplicitMusicOmitted,
      musicDecision,
      soundDesignDecision,
      rawOutcome,
      plannedCount,
      resolvedCount,
      unresolvedCount,
      omittedSilenceCount,
    };
  }

  if (isMissingPlan) {
    return {
      stateKind: "missing_plan",
      headline: "Missing Audio Plan",
      explanation:
        audioIntentions.length > 0
          ? "Audio intentions exist, but no server-resolved audio plan has been persisted yet."
          : "No resolved audio plan is attached to this storyboard yet. This is distinct from intentional silence.",
      badgeLabel: "No Audio Plan",
      badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
      panelClass: "border-slate-300 bg-slate-50 text-slate-900",
      hasDegradedFallback: false,
      fallbackReason,
      isIntentionalSilence: false,
      isMissingPlan: true,
      isMusicOnly: false,
      isExplicitMusicOmitted,
      musicDecision,
      soundDesignDecision,
      rawOutcome,
      plannedCount,
      resolvedCount: 0,
      unresolvedCount: 0,
      omittedSilenceCount: 0,
    };
  }

  if (isIntentionalSilence) {
    return {
      stateKind: "intentional_narration_only",
      headline: "Intentional Narration-Only Audio Plan",
      explanation:
        "The audio plan explicitly chooses narration-only delivery with zero background music, ambience, or SFX.",
      badgeLabel: "Intentional Narration-Only",
      badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-300",
      panelClass: "border-indigo-200 bg-indigo-50/60 text-indigo-950",
      hasDegradedFallback: false,
      fallbackReason,
      isIntentionalSilence: true,
      isMissingPlan: false,
      isMusicOnly: false,
      isExplicitMusicOmitted,
      musicDecision,
      soundDesignDecision,
      rawOutcome,
      plannedCount,
      resolvedCount: 0,
      unresolvedCount: 0,
      omittedSilenceCount,
    };
  }

  if (unresolvedCount > 0 && resolvedCount === 0) {
    return {
      stateKind: "unresolved_requested",
      headline: "Requested Recordings Could Not Be Resolved",
      explanation: `${unresolvedCount} audio intention(s) were planned, but none matched an eligible local recording. Unless changed or resolved, rendering will produce narration only.`,
      badgeLabel: "All Requested Unresolved",
      badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
      panelClass: "border-amber-300 bg-amber-50/80 text-amber-950",
      hasDegradedFallback: false,
      fallbackReason,
      isIntentionalSilence: false,
      isMissingPlan: false,
      isMusicOnly: false,
      isExplicitMusicOmitted,
      musicDecision,
      soundDesignDecision,
      rawOutcome,
      plannedCount,
      resolvedCount,
      unresolvedCount,
      omittedSilenceCount,
    };
  }

  if (isMusicOnly) {
    return {
      stateKind: "music_only",
      headline:
        unresolvedCount > 0
          ? "Music-Only Creative Decision (Unresolved Music Cue)"
          : "Music-Only Creative Decision",
      explanation:
        unresolvedCount > 0
          ? "Audio planning selected a music-only approach without ambience or SFX, though a requested music cue could not be resolved locally."
          : "Audio planning intentionally chose background music only without environmental ambience or spot SFX.",
      badgeLabel: "Music-Only Decision",
      badgeClass: "bg-blue-100 text-blue-800 border-blue-300",
      panelClass:
        unresolvedCount > 0
          ? "border-amber-300 bg-amber-50/70 text-amber-950"
          : "border-blue-200 bg-blue-50/60 text-blue-950",
      hasDegradedFallback: false,
      fallbackReason,
      isIntentionalSilence: false,
      isMissingPlan: false,
      isMusicOnly: true,
      isExplicitMusicOmitted,
      musicDecision,
      soundDesignDecision,
      rawOutcome,
      plannedCount,
      resolvedCount,
      unresolvedCount,
      omittedSilenceCount,
    };
  }

  if (resolvedCount > 0 && unresolvedCount > 0) {
    return {
      stateKind: "planned_with_unresolved",
      headline: "Soundtrack Partially Resolved",
      explanation: `${resolvedCount} intention(s) matched eligible local recordings while ${unresolvedCount} could not be resolved and will be omitted unless updated.`,
      badgeLabel: "Partially Resolved",
      badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
      panelClass: "border-amber-200 bg-amber-50/60 text-amber-950",
      hasDegradedFallback: false,
      fallbackReason,
      isIntentionalSilence: false,
      isMissingPlan: false,
      isMusicOnly: false,
      isExplicitMusicOmitted,
      musicDecision,
      soundDesignDecision,
      rawOutcome,
      plannedCount,
      resolvedCount,
      unresolvedCount,
      omittedSilenceCount,
    };
  }

  if (resolvedCount > 0) {
    return {
      stateKind: "planned",
      headline: "Soundtrack Planned & Resolved",
      explanation: `All ${resolvedCount} non-silent audio intention(s) resolved to eligible local recordings.`,
      badgeLabel: "Planned Soundtrack",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
      panelClass: "border-emerald-200 bg-emerald-50/50 text-emerald-950",
      hasDegradedFallback: false,
      fallbackReason,
      isIntentionalSilence: false,
      isMissingPlan: false,
      isMusicOnly: false,
      isExplicitMusicOmitted,
      musicDecision,
      soundDesignDecision,
      rawOutcome,
      plannedCount,
      resolvedCount,
      unresolvedCount,
      omittedSilenceCount,
    };
  }

  return {
    stateKind: "empty_unclassified",
    headline: "Empty Audio Plan (Narration Only)",
    explanation:
      "The resolved audio plan has 0 active items and is not marked as intentional silence. Generate or edit audio intentions to add sound layers.",
    badgeLabel: "Empty Audio Plan",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    panelClass: "border-slate-200 bg-slate-50/70 text-slate-800",
    hasDegradedFallback: false,
    fallbackReason,
    isIntentionalSilence: false,
    isMissingPlan: false,
    isMusicOnly: false,
    isExplicitMusicOmitted,
    musicDecision,
    soundDesignDecision,
    rawOutcome,
    plannedCount,
    resolvedCount: 0,
    unresolvedCount: 0,
    omittedSilenceCount,
  };
}

export interface AudioOutcomeDisplay {
  code: AudioOutcomeCode | null;
  label: string;
  severity: "success" | "warning" | "error" | "info";
  badgeClass: string;
  bannerClass: string;
  missingRequestedSoundtrack: boolean;
  isMixingFailure: boolean;
  isIntentionalSilence: boolean;
  summary: string;
}

export function getAudioOutcomeDisplay(params: {
  audioMix?: AudioMixTelemetry | null;
  timeline?: ExecutedAudioTimeline | null;
}): AudioOutcomeDisplay | null {
  const { audioMix, timeline } = params;
  if (!audioMix && !timeline) return null;

  const rawCode = audioMix?.outcome_code ?? timeline?.outcome_code ?? null;
  const code: AudioOutcomeCode | null = isValidAudioOutcomeCode(rawCode) ? rawCode : null;
  const backendSummary =
    (typeof audioMix?.outcome_summary === "string" && audioMix.outcome_summary.trim()) ||
    (typeof timeline?.outcome_summary === "string" && timeline.outcome_summary.trim()) ||
    null;

  switch (code) {
    case "mixed_soundtrack":
      return {
        code,
        label: "Complete Soundtrack Mixed",
        severity: "success",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        bannerClass: "bg-emerald-50/70 border-emerald-200 text-emerald-950",
        missingRequestedSoundtrack: false,
        isMixingFailure: false,
        isIntentionalSilence: false,
        summary: backendSummary || "All planned non-silent audio intentions resolved and mixed.",
      };

    case "partial_audio_resolution":
      return {
        code,
        label: "Partial Soundtrack Mixed",
        severity: "warning",
        badgeClass: "bg-amber-50 text-amber-800 border-amber-300",
        bannerClass: "bg-amber-50/80 border-amber-300 text-amber-950",
        missingRequestedSoundtrack: true,
        isMixingFailure: false,
        isIntentionalSilence: false,
        summary:
          backendSummary ||
          "Some planned audio cues resolved and mixed, while others could not resolve or were omitted.",
      };

    case "intentional_narration_only":
      return {
        code,
        label: "Intentional Narration-Only",
        severity: "info",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
        bannerClass: "bg-indigo-50/70 border-indigo-200 text-indigo-950",
        missingRequestedSoundtrack: false,
        isMixingFailure: false,
        isIntentionalSilence: true,
        summary:
          backendSummary ||
          "Intentional narration-only soundtrack (no optional music, ambience, or SFX intended).",
      };

    case "no_audio_plan":
      return {
        code,
        label: "No Audio Plan",
        severity: "info",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
        bannerClass: "bg-slate-50 border-slate-300 text-slate-800",
        missingRequestedSoundtrack: false,
        isMixingFailure: false,
        isIntentionalSilence: false,
        summary:
          backendSummary ||
          "No audio intentions or resolved audio plan were provided; rendered narration-only.",
      };

    case "unresolved_requested_audio":
      return {
        code,
        label: "Requested Audio Unresolved (Narration-Only Video)",
        severity: "warning",
        badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
        bannerClass: "bg-amber-50 border-amber-300 text-amber-950",
        missingRequestedSoundtrack: true,
        isMixingFailure: false,
        isIntentionalSilence: false,
        summary:
          backendSummary ||
          "Audio intentions were requested, but none resolved to eligible local recordings. Completed video contains narration only.",
      };

    case "timeline_or_processing_omitted":
      return {
        code,
        label: "Cues Omitted in Timeline / Processing (Narration-Only)",
        severity: "warning",
        badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
        bannerClass: "bg-amber-50 border-amber-300 text-amber-950",
        missingRequestedSoundtrack: true,
        isMixingFailure: false,
        isIntentionalSilence: false,
        summary:
          backendSummary ||
          "Requested audio resolved locally, but all placements were omitted by timeline anchor or processing safety checks (not an FFmpeg mixing crash).",
      };

    case "mixing_failure_fallback":
      return {
        code,
        label: "FFmpeg Mixing Failure Fallback (Narration Only)",
        severity: "error",
        badgeClass: "bg-rose-100 text-rose-900 border-rose-300",
        bannerClass: "bg-rose-50 border-rose-300 text-rose-950",
        missingRequestedSoundtrack: true,
        isMixingFailure: true,
        isIntentionalSilence: false,
        summary:
          backendSummary ||
          audioMix?.fallback_reason ||
          timeline?.fallback_reason ||
          "Optional soundtrack mixing failed in FFmpeg and fell back to untouched narration.",
      };

    default: {
      // Graceful handling for older pre-3G render payloads that lack outcome_code
      const fallbackUsed = Boolean(audioMix?.fallback_used || timeline?.fallback_used);
      const status = audioMix?.status ?? timeline?.status;
      if (fallbackUsed || status === "fallback_narration_only") {
        return {
          code: null,
          label: "FFmpeg Mixing Failure Fallback (Narration Only)",
          severity: "error",
          badgeClass: "bg-rose-100 text-rose-900 border-rose-300",
          bannerClass: "bg-rose-50 border-rose-300 text-rose-950",
          missingRequestedSoundtrack: true,
          isMixingFailure: true,
          isIntentionalSilence: false,
          summary:
            backendSummary ||
            audioMix?.fallback_reason ||
            "Optional soundtrack mixing failed and fell back to untouched narration.",
        };
      }
      if (status === "intentionally_silent") {
        return {
          code: null,
          label: "Intentional Narration-Only",
          severity: "info",
          badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
          bannerClass: "bg-indigo-50/70 border-indigo-200 text-indigo-950",
          missingRequestedSoundtrack: false,
          isMixingFailure: false,
          isIntentionalSilence: true,
          summary:
            backendSummary ||
            "Intentional narration-only soundtrack (no optional music, ambience, or SFX intended).",
        };
      }
      if (status === "mixed") {
        return {
          code: null,
          label: "Multi-Bus Soundtrack Mixed",
          severity: "success",
          badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
          bannerClass: "bg-emerald-50/70 border-emerald-200 text-emerald-950",
          missingRequestedSoundtrack: false,
          isMixingFailure: false,
          isIntentionalSilence: false,
          summary: backendSummary || "Multi-bus soundtrack mixed.",
        };
      }
      return {
        code: null,
        label: "Narration Only",
        severity: "info",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
        bannerClass: "bg-slate-50 border-slate-300 text-slate-800",
        missingRequestedSoundtrack: false,
        isMixingFailure: false,
        isIntentionalSilence: false,
        summary: backendSummary || "Rendered with narration only.",
      };
    }
  }
}

/**
 * Derive a clean human-readable asset name from asset ID or relative path
 * without exposing server filesystem paths.
 */
export function deriveAssetDisplayName(
  selectedAssetId?: string | null,
  selectedAssetPath?: string | null
): string {
  if (selectedAssetPath && selectedAssetPath.trim()) {
    const parts = selectedAssetPath.replace(/\\/g, "/").split("/");
    const filename = parts[parts.length - 1] || "";
    const stem = filename.replace(/\.[^.]+$/, "");
    if (stem) {
      return stem.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  if (selectedAssetId && selectedAssetId.trim()) {
    return selectedAssetId.trim();
  }
  return "Unknown Asset";
}

export function formatTimingAnchor(anchor: AudioTimingAnchor): string {
  const offsetNote =
    typeof anchor.offset_seconds === "number" && Math.abs(anchor.offset_seconds) >= 0.01
      ? ` (${anchor.offset_seconds > 0 ? "+" : ""}${anchor.offset_seconds.toFixed(1)}s)`
      : "";

  switch (anchor.kind) {
    case "entire_video":
      return `Entire Video${offsetNote}`;
    case "narrative_section":
      return `Scenes ${anchor.scene_index ?? "?"}–${anchor.end_scene_index ?? "?"}${offsetNote}`;
    case "scene_start":
      return `Scene ${anchor.scene_index ?? "?"} Start${offsetNote}`;
    case "scene_duration":
      return `Scene ${anchor.scene_index ?? "?"} Duration${offsetNote}`;
    case "beat_start":
      return `Beat ${anchor.beat_id || "?"}${anchor.scene_index ? ` (Scene ${anchor.scene_index})` : ""} Start${offsetNote}`;
    case "beat_duration":
      return `Beat ${anchor.beat_id || "?"}${anchor.scene_index ? ` (Scene ${anchor.scene_index})` : ""} Duration${offsetNote}`;
    case "narration_phrase": {
      const scope = anchor.beat_id
        ? ` in Beat ${anchor.beat_id}`
        : anchor.scene_index
        ? ` in Scene ${anchor.scene_index}`
        : "";
      const occ = anchor.phrase_occurrence && anchor.phrase_occurrence > 1
        ? ` (occurrence #${anchor.phrase_occurrence})`
        : "";
      return `Phrase "${anchor.narration_phrase || ""}"${scope}${occ}${offsetNote}`;
    }
    default:
      return `${String(anchor.kind)}${offsetNote}`;
  }
}

// ============================================================================
// Narration Normalization & Phrase Occurrence Matching (Matches Backend)
// ============================================================================

export function normalizeNarrationTextForAudio(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function countNarrationPhraseOccurrences(haystack: string, needle: string): number {
  const h = normalizeNarrationTextForAudio(haystack);
  const n = normalizeNarrationTextForAudio(needle);
  if (!h || !n) return 0;
  const regex = new RegExp(`(?:^|\\s)${escapeRegExp(n)}(?=\\s|$)`, "g");
  let count = 0;
  let match: RegExpExecArray | null = regex.exec(h);
  while (match !== null) {
    count += 1;
    // Advance past only the first character of the match so overlapping spaces between consecutive identical phrases still count
    regex.lastIndex = match.index + 1;
    match = regex.exec(h);
  }
  return count;
}

// ============================================================================
// Validation (Matches Backend app/audio/planning.py Contract)
// ============================================================================

export function validateAudioTimingAnchor(
  anchor: AudioTimingAnchor,
  scenes: StoryboardScene[],
  scriptNarration: string = "",
  label: string = "Anchor"
): string[] {
  const errors: string[] = [];

  if (!isValidTimingAnchorKind(anchor.kind)) {
    errors.push(`${label}: invalid timing anchor kind '${String(anchor.kind)}'.`);
    return errors;
  }

  const offset = anchor.offset_seconds ?? 0;
  if (typeof offset !== "number" || !Number.isFinite(offset) || offset < -10 || offset > 30) {
    errors.push(`${label}: offset_seconds must be between -10.0 and 30.0.`);
  }

  const occ = anchor.phrase_occurrence ?? 1;
  if (!Number.isInteger(occ) || occ < 1) {
    errors.push(`${label}: phrase_occurrence must be an integer >= 1.`);
  }

  const sceneMap = new Map<number, string>();
  const beatMap = new Map<string, { sceneIndex: number; text: string }>();
  const joinedParts: string[] = [];

  scenes.forEach((sc, idx) => {
    const scIdx = typeof sc.index === "number" ? sc.index : idx + 1;
    const scNarr = sc.narration || "";
    sceneMap.set(scIdx, scNarr);
    if (scNarr.trim()) joinedParts.push(scNarr.trim());
    for (const beat of sc.visual_beats || []) {
      if (beat.id && beat.id.trim()) {
        beatMap.set(beat.id.trim(), {
          sceneIndex: scIdx,
          text: beat.narration_text || "",
        });
      }
    }
  });

  const fullNarration = scriptNarration.trim() ? scriptNarration : joinedParts.join(" ");

  if (anchor.kind === "entire_video") {
    if (anchor.scene_index != null || anchor.end_scene_index != null) {
      errors.push(`${label}: 'entire_video' cannot specify scene_index or end_scene_index.`);
    }
    if (anchor.beat_id && anchor.beat_id.trim()) {
      errors.push(`${label}: 'entire_video' cannot specify beat_id.`);
    }
    if (anchor.narration_phrase && anchor.narration_phrase.trim()) {
      errors.push(`${label}: 'entire_video' cannot specify narration_phrase.`);
    }
    if (offset < 0) {
      errors.push(`${label}: 'entire_video' cannot use a negative offset_seconds.`);
    }
  } else if (anchor.kind === "scene_start" || anchor.kind === "scene_duration") {
    if (anchor.scene_index == null) {
      errors.push(`${label}: '${anchor.kind}' requires a scene selection.`);
    } else if (scenes.length > 0 && !sceneMap.has(anchor.scene_index)) {
      errors.push(`${label}: scene ${anchor.scene_index} does not exist.`);
    }
    if (anchor.end_scene_index != null) {
      errors.push(`${label}: '${anchor.kind}' cannot specify end_scene_index.`);
    }
    if (anchor.beat_id && anchor.beat_id.trim()) {
      errors.push(`${label}: '${anchor.kind}' cannot specify beat_id.`);
    }
    if (anchor.narration_phrase && anchor.narration_phrase.trim()) {
      errors.push(`${label}: '${anchor.kind}' cannot specify narration_phrase.`);
    }
  } else if (anchor.kind === "narrative_section") {
    if (anchor.scene_index == null || anchor.end_scene_index == null) {
      errors.push(`${label}: 'narrative_section' requires both start and end scene.`);
    } else {
      if (anchor.end_scene_index < anchor.scene_index) {
        errors.push(`${label}: end scene (${anchor.end_scene_index}) cannot be less than start scene (${anchor.scene_index}).`);
      }
      if (scenes.length > 0 && (!sceneMap.has(anchor.scene_index) || !sceneMap.has(anchor.end_scene_index))) {
        errors.push(`${label}: selected scene range does not exist in storyboard.`);
      }
    }
    if (anchor.beat_id && anchor.beat_id.trim()) {
      errors.push(`${label}: 'narrative_section' cannot specify beat_id.`);
    }
    if (anchor.narration_phrase && anchor.narration_phrase.trim()) {
      errors.push(`${label}: 'narrative_section' cannot specify narration_phrase.`);
    }
  } else if (anchor.kind === "beat_start" || anchor.kind === "beat_duration") {
    const bid = (anchor.beat_id || "").trim();
    if (!bid) {
      errors.push(`${label}: '${anchor.kind}' requires a visual beat selection.`);
    } else if (scenes.length > 0) {
      const beatInfo = beatMap.get(bid);
      if (!beatInfo) {
        errors.push(`${label}: beat '${bid}' does not exist in storyboard.`);
      } else if (anchor.scene_index != null && beatInfo.sceneIndex !== anchor.scene_index) {
        errors.push(`${label}: beat '${bid}' belongs to Scene ${beatInfo.sceneIndex}, not Scene ${anchor.scene_index}.`);
      }
    }
  } else if (anchor.kind === "narration_phrase") {
    const phrase = (anchor.narration_phrase || "").trim();
    if (!phrase) {
      errors.push(`${label}: 'narration_phrase' requires a non-empty spoken phrase.`);
      return errors;
    }
    if (anchor.end_scene_index != null) {
      errors.push(`${label}: 'narration_phrase' cannot specify end_scene_index.`);
    }
    if (scenes.length > 0 || fullNarration.trim()) {
      let scopeText = fullNarration;
      let scopeDesc = "script narration";
      if (anchor.beat_id && anchor.beat_id.trim()) {
        const bid = anchor.beat_id.trim();
        const beatInfo = beatMap.get(bid);
        if (!beatInfo) {
          errors.push(`${label}: beat '${bid}' does not exist in storyboard.`);
          return errors;
        }
        if (anchor.scene_index != null && beatInfo.sceneIndex !== anchor.scene_index) {
          errors.push(`${label}: beat '${bid}' belongs to Scene ${beatInfo.sceneIndex}, not Scene ${anchor.scene_index}.`);
          return errors;
        }
        scopeText = beatInfo.text;
        scopeDesc = `beat '${bid}'`;
      } else if (anchor.scene_index != null) {
        const scText = sceneMap.get(anchor.scene_index);
        if (scText === undefined) {
          errors.push(`${label}: scene ${anchor.scene_index} does not exist.`);
          return errors;
        }
        scopeText = scText;
        scopeDesc = `scene ${anchor.scene_index}`;
      }

      const count = countNarrationPhraseOccurrences(scopeText, phrase);
      if (count === 0) {
        errors.push(`${label}: phrase '${phrase}' was not found verbatim in ${scopeDesc}.`);
      } else if (occ > count) {
        errors.push(`${label}: phrase '${phrase}' occurrence #${occ} exceeds actual occurrences (${count}) in ${scopeDesc}.`);
      }
    }
  }

  return errors;
}

function anchorIdentityKey(anchor: AudioTimingAnchor): string {
  return JSON.stringify([
    anchor.kind,
    anchor.scene_index ?? null,
    anchor.end_scene_index ?? null,
    (anchor.beat_id || "").trim() || null,
    normalizeNarrationTextForAudio(anchor.narration_phrase || "") || null,
    anchor.phrase_occurrence ?? 1,
    Number((anchor.offset_seconds ?? 0).toFixed(3)),
  ]);
}

export function validateAudioPlaybackIntent(
  playback: AudioPlaybackIntent,
  scenes: StoryboardScene[],
  scriptNarration: string = "",
  label: string = "Playback"
): string[] {
  const errors: string[] = [];

  if (!isValidPlaybackBehavior(playback.behavior)) {
    errors.push(`${label}: invalid playback behavior '${String(playback.behavior)}'.`);
    return errors;
  }
  if (!isValidDurationMode(playback.duration_mode)) {
    errors.push(`${label}: invalid duration mode '${String(playback.duration_mode)}'.`);
  }

  if (playback.behavior === "one_shot" && playback.allow_looping) {
    errors.push(`${label}: one_shot playback cannot enable allow_looping.`);
  }

  if (playback.duration_mode === "bounded_seconds") {
    if (
      typeof playback.target_duration_seconds !== "number" ||
      !Number.isFinite(playback.target_duration_seconds) ||
      playback.target_duration_seconds <= 0 ||
      playback.target_duration_seconds > 300
    ) {
      errors.push(`${label}: bounded_seconds requires target_duration_seconds between 0.1 and 300.`);
    }
  }

  if (playback.behavior === "repeated_events") {
    if (playback.allow_looping) {
      errors.push(`${label}: repeated_events cannot enable continuous looping.`);
    }
    const repeatAnchors = playback.repeat_anchors || [];
    if (repeatAnchors.length > 0) {
      if (repeatAnchors.length < 2) {
        errors.push(`${label}: repeated_events with repeat_anchors requires at least 2 anchors.`);
      }
      if (playback.repeat_count != null && playback.repeat_count !== repeatAnchors.length) {
        errors.push(
          `${label}: repeat_count (${playback.repeat_count}) must match number of repeat_anchors (${repeatAnchors.length}).`
        );
      }
      const seen = new Set<string>();
      repeatAnchors.forEach((ra, idx) => {
        if (ra.kind === "entire_video" || ra.kind === "narrative_section") {
          errors.push(`${label}: repeat anchor #${idx + 1} cannot use broad span '${ra.kind}'.`);
        }
        const key = anchorIdentityKey(ra);
        if (seen.has(key)) {
          errors.push(`${label}: repeat anchor #${idx + 1} duplicates an earlier occurrence.`);
        }
        seen.add(key);
        errors.push(
          ...validateAudioTimingAnchor(ra, scenes, scriptNarration, `${label} repeat anchor #${idx + 1}`)
        );
      });
    } else if (
      playback.repeat_count == null ||
      !Number.isInteger(playback.repeat_count) ||
      playback.repeat_count < 2 ||
      playback.repeat_count > 12
    ) {
      errors.push(`${label}: repeated_events requires repeat_count (2–12) or at least 2 repeat_anchors.`);
    }
  } else {
    if (playback.repeat_count != null || (playback.repeat_anchors && playback.repeat_anchors.length > 0)) {
      errors.push(`${label}: repeat_count and repeat_anchors are only valid for repeated_events.`);
    }
  }

  return errors;
}

export function validateAudioIntention(
  intention: AudioIntention,
  scenes: StoryboardScene[],
  scriptNarration: string = ""
): string[] {
  const errors: string[] = [];
  const label = `Audio intention '${intention.intention_id || "unnamed"}'`;

  if (!intention.intention_id || !intention.intention_id.trim()) {
    errors.push("Audio intention is missing a non-empty intention_id.");
  }
  if (!isValidAudioAssetType(intention.asset_type)) {
    errors.push(`${label}: invalid asset_type '${String(intention.asset_type)}'.`);
  }
  if (!intention.description || !intention.description.trim()) {
    errors.push(`${label}: description is required.`);
  }
  if (!isValidAudioProminence(intention.prominence)) {
    errors.push(`${label}: invalid prominence '${String(intention.prominence)}'.`);
  }
  if (!intention.anchor || typeof intention.anchor !== "object") {
    errors.push(`${label}: timing anchor is required.`);
  } else {
    errors.push(...validateAudioTimingAnchor(intention.anchor, scenes, scriptNarration, label));
  }
  if (!intention.playback || typeof intention.playback !== "object") {
    errors.push(`${label}: playback intent is required.`);
  } else {
    errors.push(...validateAudioPlaybackIntent(intention.playback, scenes, scriptNarration, label));
  }

  return errors;
}

export function validateAudioIntentionsList(
  intentions: AudioIntention[],
  scenes: StoryboardScene[],
  scriptNarration: string = ""
): string[] {
  const errors: string[] = [];
  const seenIds = new Set<string>();

  intentions.forEach((it, idx) => {
    const iid = (it.intention_id || "").trim();
    if (!iid) {
      errors.push(`Audio intention #${idx + 1} has an empty intention_id.`);
    } else if (seenIds.has(iid)) {
      errors.push(`Duplicate audio intention_id '${iid}'.`);
    } else {
      seenIds.add(iid);
    }
    errors.push(...validateAudioIntention(it, scenes, scriptNarration));
  });

  return errors;
}

// ============================================================================
// Strict Parsing (Never Silently Converts Malformed Plans Into Valid Empty)
// ============================================================================

export interface ParsedStoryboardAudioState {
  hasAudioIntentionsField: boolean;
  audioIntentions: AudioIntention[];
  hasResolvedPlanField: boolean;
  resolvedAudioPlan: ResolvedAudioPlan | null;
  validationErrors: string[];
  isValid: boolean;
}

export function parseAndValidateStoryboardAudio(
  storyboardObj: Record<string, unknown>,
  scenes: StoryboardScene[],
  scriptNarration: string = ""
): ParsedStoryboardAudioState {
  const validationErrors: string[] = [];
  const hasAudioIntentionsField = "audio_intentions" in storyboardObj && storyboardObj.audio_intentions !== undefined;
  const hasResolvedPlanField =
    "resolved_audio_plan" in storyboardObj &&
    storyboardObj.resolved_audio_plan !== undefined &&
    storyboardObj.resolved_audio_plan !== null;

  const parsedIntentions: AudioIntention[] = [];

  if (hasAudioIntentionsField) {
    if (!Array.isArray(storyboardObj.audio_intentions)) {
      validationErrors.push("Malformed storyboard audio_intentions: expected an array.");
    } else {
      storyboardObj.audio_intentions.forEach((raw, idx) => {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
          validationErrors.push(`Malformed audio intention at index ${idx}: expected an object.`);
          return;
        }
        const r = raw as Record<string, unknown>;
        if (!isValidAudioAssetType(r.asset_type)) {
          validationErrors.push(
            `Audio intention #${idx + 1} (${String(r.intention_id || "unknown")}): invalid asset_type '${String(r.asset_type)}'.`
          );
        }
        if (!r.anchor || typeof r.anchor !== "object" || Array.isArray(r.anchor)) {
          validationErrors.push(
            `Audio intention #${idx + 1} (${String(r.intention_id || "unknown")}): missing or malformed anchor.`
          );
        }
        if (!r.playback || typeof r.playback !== "object" || Array.isArray(r.playback)) {
          validationErrors.push(
            `Audio intention #${idx + 1} (${String(r.intention_id || "unknown")}): missing or malformed playback intent.`
          );
        }

        const item: AudioIntention = {
          intention_id: typeof r.intention_id === "string" ? r.intention_id : "",
          asset_type: (isValidAudioAssetType(r.asset_type) ? r.asset_type : "sfx") as AudioAssetType,
          description: typeof r.description === "string" ? r.description : "",
          identity_tags: Array.isArray(r.identity_tags) ? r.identity_tags.filter((x): x is string => typeof x === "string") : [],
          moods: Array.isArray(r.moods) ? r.moods.filter((x): x is string => typeof x === "string") : [],
          environments: Array.isArray(r.environments) ? r.environments.filter((x): x is string => typeof x === "string") : [],
          events: Array.isArray(r.events) ? r.events.filter((x): x is string => typeof x === "string") : [],
          energy: isValidAudioEnergy(r.energy) ? r.energy : null,
          narrative_purpose: typeof r.narrative_purpose === "string" ? r.narrative_purpose : "",
          anchor: (r.anchor && typeof r.anchor === "object" && !Array.isArray(r.anchor)
            ? r.anchor
            : { kind: "entire_video" }) as AudioTimingAnchor,
          playback: (r.playback && typeof r.playback === "object" && !Array.isArray(r.playback)
            ? {
                behavior: "one_shot",
                duration_mode: "natural",
                preserve_transient_decay: true,
                allow_looping: false,
                ...(r.playback as Record<string, unknown>),
              }
            : {
                behavior: "one_shot",
                duration_mode: "natural",
                preserve_transient_decay: true,
                allow_looping: false,
              }) as AudioPlaybackIntent,
          prominence: (isValidAudioProminence(r.prominence) ? r.prominence : "subtle") as AudioProminence,
          allow_creative_substitution: Boolean(r.allow_creative_substitution),
          context_constraints: Array.isArray(r.context_constraints)
            ? r.context_constraints.filter((x): x is string => typeof x === "string")
            : [],
        };

        parsedIntentions.push(item);
      });

      if (validationErrors.length === 0) {
        validationErrors.push(...validateAudioIntentionsList(parsedIntentions, scenes, scriptNarration));
      }
    }
  }

  let resolvedAudioPlan: ResolvedAudioPlan | null = null;
  if (hasResolvedPlanField) {
    const rawPlan = storyboardObj.resolved_audio_plan;
    if (!rawPlan || typeof rawPlan !== "object" || Array.isArray(rawPlan)) {
      validationErrors.push("Malformed resolved_audio_plan: expected an object.");
    } else {
      const p = rawPlan as Record<string, unknown>;
      if (!Array.isArray(p.items)) {
        validationErrors.push("Malformed resolved_audio_plan: 'items' must be an array.");
      } else {
        const itemsValid = p.items.every((it, idx) => {
          if (!it || typeof it !== "object" || Array.isArray(it)) {
            validationErrors.push(`Malformed resolved_audio_plan item at index ${idx}.`);
            return false;
          }
          const rec = it as Record<string, unknown>;
          if (!isValidResolutionStatus(rec.status)) {
            validationErrors.push(
              `Malformed resolved_audio_plan item #${idx + 1}: invalid status '${String(rec.status)}'.`
            );
            return false;
          }
          if (!rec.intention || typeof rec.intention !== "object" || Array.isArray(rec.intention)) {
            validationErrors.push(`Malformed resolved_audio_plan item #${idx + 1}: missing intention.`);
            return false;
          }
          return true;
        });

        if (itemsValid) {
          resolvedAudioPlan = {
            ...(rawPlan as ResolvedAudioPlan),
            intentional_silence:
              typeof p.intentional_silence === "boolean" ? p.intentional_silence : false,
          };
        }
      }
    }
  }

  return {
    hasAudioIntentionsField,
    audioIntentions: parsedIntentions,
    hasResolvedPlanField,
    resolvedAudioPlan,
    validationErrors,
    isValid: validationErrors.length === 0,
  };
}

export function parseAudioDirection(raw: unknown): AudioDirection {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const rawCues = Array.isArray(obj.music_cues) ? obj.music_cues : [];
  const music_cues: MusicCueDirection[] = rawCues
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object" && !Array.isArray(c)))
    .map((c) => ({
      section: typeof c.section === "string" && c.section.trim() ? c.section : "entire_video",
      description: typeof c.description === "string" ? c.description : "",
      moods: Array.isArray(c.moods) ? c.moods.filter((x): x is string => typeof x === "string") : [],
      energy: isValidAudioEnergy(c.energy) ? c.energy : "low",
      musical_characteristics: Array.isArray(c.musical_characteristics)
        ? c.musical_characteristics.filter((x): x is string => typeof x === "string")
        : [],
      prominence: isValidAudioProminence(c.prominence) ? c.prominence : "background",
      allow_creative_substitution:
        typeof c.allow_creative_substitution === "boolean" ? c.allow_creative_substitution : true,
    }));

  return {
    voice_identifier: typeof obj.voice_identifier === "string" && obj.voice_identifier.trim() ? obj.voice_identifier : "am_adam",
    default_speech_speed:
      typeof obj.default_speech_speed === "number" && Number.isFinite(obj.default_speech_speed)
        ? obj.default_speech_speed
        : 1.0,
    use_background_music: typeof obj.use_background_music === "boolean" ? obj.use_background_music : true,
    music_cues,
    ambience_approach: typeof obj.ambience_approach === "string" ? obj.ambience_approach : "",
    sound_design_preferences:
      typeof obj.sound_design_preferences === "string" ? obj.sound_design_preferences : "",
    context_constraints: Array.isArray(obj.context_constraints)
      ? obj.context_constraints.filter((x): x is string => typeof x === "string")
      : [],
  };
}

// ============================================================================
// Intention Construction & Render Correlation Helpers
// ============================================================================

export function generateUniqueIntentionId(
  assetType: AudioAssetType,
  existing: AudioIntention[]
): string {
  const existingSet = new Set(existing.map((it) => it.intention_id));
  const prefix = assetType === "music" ? "music" : assetType === "ambience" ? "amb" : "sfx";
  let idx = 1;
  while (existingSet.has(`${prefix}_cue_${idx}`)) {
    idx += 1;
  }
  return `${prefix}_cue_${idx}`;
}

export function createDefaultAudioIntention(
  assetType: AudioAssetType,
  existing: AudioIntention[],
  defaultSceneIndex: number = 1
): AudioIntention {
  const id = generateUniqueIntentionId(assetType, existing);
  if (assetType === "music") {
    return {
      intention_id: id,
      asset_type: "music",
      description: "",
      identity_tags: [],
      moods: [],
      environments: [],
      events: [],
      energy: "low",
      narrative_purpose: "",
      anchor: { kind: "entire_video", offset_seconds: 0 },
      playback: {
        behavior: "loop_or_extend",
        duration_mode: "match_anchor",
        preserve_transient_decay: true,
        allow_looping: true,
        fade_in_seconds: 1.0,
        fade_out_seconds: 1.5,
      },
      prominence: "background",
      allow_creative_substitution: true,
      context_constraints: [],
    };
  }
  if (assetType === "ambience") {
    return {
      intention_id: id,
      asset_type: "ambience",
      description: "",
      identity_tags: [],
      moods: [],
      environments: [],
      events: [],
      energy: "low",
      narrative_purpose: "",
      anchor: { kind: "scene_duration", scene_index: defaultSceneIndex, offset_seconds: 0 },
      playback: {
        behavior: "loop_or_extend",
        duration_mode: "match_anchor",
        preserve_transient_decay: true,
        allow_looping: true,
        fade_in_seconds: 0.5,
        fade_out_seconds: 0.8,
      },
      prominence: "subtle",
      allow_creative_substitution: false,
      context_constraints: [],
    };
  }
  return {
    intention_id: id,
    asset_type: "sfx",
    description: "",
    identity_tags: [],
    moods: [],
    environments: [],
    events: [],
    energy: "medium",
    narrative_purpose: "",
    anchor: { kind: "scene_start", scene_index: defaultSceneIndex, offset_seconds: 0 },
    playback: {
      behavior: "one_shot",
      duration_mode: "natural",
      preserve_transient_decay: true,
      allow_looping: false,
    },
    prominence: "subtle",
    allow_creative_substitution: false,
    context_constraints: [],
  };
}

export interface IntentionMixCorrelation {
  mixedClips: ClipGainDecision[];
  omissions: ProcessingOmission[];
  state: "mixed" | "omitted" | "pending";
}

export function correlateIntentionWithRenderMix(
  intentionId: string,
  resolvedItem: ResolvedAudioItem | undefined,
  audioMix?: AudioMixTelemetry | null
): IntentionMixCorrelation {
  if (!audioMix) {
    return { mixedClips: [], omissions: [], state: "pending" };
  }

  const mixedClips = (audioMix.clip_gains || []).filter(
    (c) =>
      c.placement_id === intentionId ||
      c.placement_id.startsWith(`${intentionId}__`) ||
      (resolvedItem?.selected_asset_id && c.asset_id === resolvedItem.selected_asset_id && c.bus === resolvedItem.intention.asset_type)
  );
  const omissions = (audioMix.omissions || []).filter((o) => o.intention_id === intentionId);

  if (mixedClips.length > 0) {
    return { mixedClips, omissions, state: "mixed" };
  }
  if (omissions.length > 0) {
    return { mixedClips: [], omissions, state: "omitted" };
  }
  return { mixedClips: [], omissions: [], state: "pending" };
}

export function groupAudioIntentionsByCategory(
  intentions: AudioIntention[],
  resolvedPlan?: ResolvedAudioPlan | null
): Record<
  AudioAssetType,
  Array<{ intention: AudioIntention; resolved?: ResolvedAudioItem }>
> {
  const resolvedById = new Map<string, ResolvedAudioItem>();
  for (const item of resolvedPlan?.items || []) {
    if (item.intention?.intention_id) {
      resolvedById.set(item.intention.intention_id, item);
    }
  }

  const grouped: Record<
    AudioAssetType,
    Array<{ intention: AudioIntention; resolved?: ResolvedAudioItem }>
  > = {
    music: [],
    ambience: [],
    sfx: [],
  };

  for (const intention of intentions) {
    const entry = {
      intention,
      resolved: resolvedById.get(intention.intention_id),
    };
    if (intention.asset_type === "music") {
      grouped.music.push(entry);
    } else if (intention.asset_type === "ambience") {
      grouped.ambience.push(entry);
    } else {
      grouped.sfx.push(entry);
    }
  }

  // Also include any resolved items whose intention_id was synthesized from Video Bible (e.g. music_*)
  // and not yet duplicated in storyboard intentions
  const seenIds = new Set(intentions.map((it) => it.intention_id));
  for (const item of resolvedPlan?.items || []) {
    if (item.intention?.intention_id && !seenIds.has(item.intention.intention_id)) {
      const cat = isValidAudioAssetType(item.intention.asset_type)
        ? item.intention.asset_type
        : "sfx";
      grouped[cat].push({ intention: item.intention, resolved: item });
    }
  }

  return grouped;
}

// ============================================================================
// Generation-Aware Media Cache Version Helpers (Phase 3E / 3F)
// ============================================================================

/**
 * Compute an authoritative cache version key for the uncaptioned rendered MP4.
 * Never relies solely on `audio_plan_identity_hash` because `remix` mode produces
 * a new audio output stream and immutable generation file path without changing
 * the audio plan identity hash.
 */
export function computeUncaptionedVideoVersion(renderStep?: StepOut | null): string {
  const out = (renderStep?.output && typeof renderStep.output === "object"
    ? renderStep.output
    : {}) as Record<string, unknown>;
  const renderData = (out.render && typeof out.render === "object"
    ? out.render
    : out) as RenderData;
  const meta = (out.meta && typeof out.meta === "object"
    ? out.meta
    : undefined) as RenderMeta | undefined;

  const videoPath =
    (typeof renderData.video_path === "string" && renderData.video_path) ||
    (typeof out.video_path === "string" && out.video_path) ||
    "no-path";
  const executionId =
    (typeof meta?.execution_id === "string" && meta.execution_id) || "no-exec";
  const audioStreamHash =
    renderData.audio_remux?.encoded_audio_stream_hash ||
    meta?.audio_remux?.encoded_audio_stream_hash ||
    "no-audio-hash";
  const mixStamp =
    renderData.audio_remux?.remux_elapsed_seconds ??
    renderData.audio_mix?.mixing_elapsed_seconds ??
    meta?.latency_seconds ??
    "no-mix";

  return [
    videoPath,
    executionId,
    audioStreamHash,
    String(mixStamp),
    renderStep?.finished_at ?? "no-finish",
    String(renderStep?.revisions_count ?? 0),
  ].join("|");
}

/**
 * Compute an authoritative cache version key for the burned-in captioned MP4.
 */
export function computeCaptionedVideoVersion(params: {
  renderStep?: StepOut | null;
  subtitlesStep?: StepOut | null;
  voiceoverStep?: StepOut | null;
  scriptStep?: StepOut | null;
  storyboardStep?: StepOut | null;
  fallbackSubtitlesVersion?: string | null;
}): string {
  const {
    renderStep,
    subtitlesStep,
    voiceoverStep,
    scriptStep,
    storyboardStep,
    fallbackSubtitlesVersion,
  } = params;

  const subOut = (subtitlesStep?.output && typeof subtitlesStep.output === "object"
    ? subtitlesStep.output
    : {}) as Record<string, unknown>;
  const subPayload = (subOut.subtitles && typeof subOut.subtitles === "object"
    ? subOut.subtitles
    : undefined) as SubtitleData | undefined;
  const subMeta = (subOut.meta && typeof subOut.meta === "object"
    ? subOut.meta
    : undefined) as SubtitleMeta | undefined;

  const captionedPath =
    subPayload?.captioned_video_path ||
    (typeof subOut.captioned_video_path === "string" ? subOut.captioned_video_path : "") ||
    subPayload?.captioned_file ||
    "no-cap-path";
  const alignmentHash =
    (typeof subMeta?.alignment_hash === "string" ? subMeta.alignment_hash : undefined) ??
    subPayload?.alignment_hash ??
    fallbackSubtitlesVersion ??
    "no-align";

  return [
    computeUncaptionedVideoVersion(renderStep),
    captionedPath,
    alignmentHash,
    String(subMeta?.captioned_burned ?? "unknown"),
    String(subMeta?.audio_remuxed ?? false),
    subtitlesStep?.finished_at ?? "no-sub-finish",
    String(subtitlesStep?.revisions_count ?? 0),
    voiceoverStep?.finished_at ?? "no-vo-finish",
    String(scriptStep?.revisions_count ?? 0),
    String(storyboardStep?.revisions_count ?? 0),
  ].join("|");
}

