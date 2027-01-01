import type { components } from "./api-types";

export type VisualStyleId =
  | "legacy_default"
  | "stickman_tactical_explainer"
  | "stylized_2d_narrative";

export const DEFAULT_VISUAL_STYLE_ID: VisualStyleId = "legacy_default";

export interface VisualStyleSummaryOut {
  id: VisualStyleId;
  name: string;
  version: number;
  category: string;
  description: string;
  preview_image_path: string;
  is_default: boolean;
}

export interface VisualStylesListOut {
  default_style_id: VisualStyleId;
  styles: VisualStyleSummaryOut[];
}

export interface VideoStyleUpdate {
  visual_style_id: VisualStyleId;
}

export type User = components["schemas"]["UserOut"];
export type UserCreate = components["schemas"]["UserCreate"];
export type Token = components["schemas"]["Token"];

export type Channel = components["schemas"]["ChannelOut"] & {
  default_visual_style_id?: VisualStyleId | null;
};
export type ChannelCreate = components["schemas"]["ChannelCreate"] & {
  default_visual_style_id?: VisualStyleId | null;
};
export type ChannelUpdate = components["schemas"]["ChannelUpdate"] & {
  default_visual_style_id?: VisualStyleId | null;
};

export type VideoDurationMode = "auto" | "manual";

export const MIN_VIDEO_DURATION_SECONDS = 30;
export const MAX_VIDEO_DURATION_SECONDS = 180;
export const DURATION_PRESETS = [30, 45, 60, 90, 120, 180] as const;

export type VideoSummary = components["schemas"]["VideoSummary"] & {
  visual_style_id?: VisualStyleId | null;
  visual_style_version?: number | null;
  duration_mode?: VideoDurationMode;
  target_duration?: number | null;
};
export type VideoDetail = components["schemas"]["VideoDetail"] & {
  visual_style_id?: VisualStyleId | null;
  visual_style_version?: number | null;
  visual_style_snapshot?: Record<string, unknown> | null;
  duration_mode?: VideoDurationMode;
  target_duration?: number | null;
};
export type VideoCreate = Omit<components["schemas"]["VideoCreate"], "visual_style_id"> & {
  visual_style_id: VisualStyleId;
  duration_mode?: VideoDurationMode;
  target_duration?: number | null;
};

export interface JobOut {
  id: string;
  video_id: string;
  step_name: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled" | string;
  run_all: boolean;
  attempts: number;
  max_attempts: number;
  scheduled_at: string;
  started_at: string | null;
  finished_at: string | null;
  worker_id: string | null;
  error: string | null;
  attempt_state?: string | null;
  current_operation?: string | null;
  attempt_started_at?: string | null;
  operation_started_at?: string | null;
  attempt_elapsed_seconds?: number | null;
  operation_elapsed_seconds?: number | null;
  remaining_deadline_seconds?: number | null;
  progress_current?: number | null;
  progress_total?: number | null;
  progress_label?: string | null;
  last_progress_at?: string | null;
  last_heartbeat_at?: string | null;
  lease_expires_at?: string | null;
  heartbeat_age_seconds?: number | null;
  heartbeat_fresh?: boolean;
  retry_scheduled_at?: string | null;
  failure_code?: string | null;
  previous_failure_code?: string | null;
  attempt_error?: string | null;
  previous_attempt_error?: string | null;
  operation_kind?: string | null;
  target_beat_id?: string | null;
}

export type StepOut = components["schemas"]["StepOut"] & {
  revisions_count?: number;
};
export type StepStatus = "pending" | "running" | "awaiting_approval" | "done" | "failed" | "stale";
export type VideoStatus = "draft" | "in_progress" | "completed" | "failed";

export interface StepRevision {
  id: string;
  step_id: string;
  version: number;
  output: Record<string, unknown> | null;
  user_prompt: string | null;
  change_summary: string | null;
  created_at: string;
}

export const PIPELINE_STEP_NAMES = [
  "creative",
  "video_bible",
  "storyboard",
  "images",
  "voiceover",
  "render",
  "subtitles",
] as const;

export const LEGACY_CREATIVE_STEP_NAMES = ["creative_direction", "script"] as const;
export const ALL_PIPELINE_STEP_NAMES = [
  ...PIPELINE_STEP_NAMES,
  ...LEGACY_CREATIVE_STEP_NAMES,
] as const;

export type PipelineStepName = (typeof ALL_PIPELINE_STEP_NAMES)[number];

export function isPipelineStepName(value: string | null | undefined): value is PipelineStepName {
  return Boolean(value && (ALL_PIPELINE_STEP_NAMES as readonly string[]).includes(value));
}

export function isLegacyCreativeStepName(stepName: string): boolean {
  return (LEGACY_CREATIVE_STEP_NAMES as readonly string[]).includes(stepName.toLowerCase());
}

export function getPipelineStepLabel(stepName: string): string {
  if (stepName === "creative") return "Creative";
  if (stepName === "creative_direction") return "Creative Direction";
  if (stepName === "video_bible") return "Characters & World";
  return stepName.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

export const DEFAULT_SUBTITLE_STYLE_ID = "clean_cinematic" as const;

export type SubtitleStyleId =
  | "clean_cinematic"
  | "remotion_neon"
  | "dynamic_highlight"
  | "big_story"
  | (string & {});

export interface SubtitleStyleOut {
  id: string;
  name: string;
  description: string;
  is_default: boolean;
}

export interface WordTimestamp {
  text: string;
  start: number;
  end: number;
  confidence?: number;
}

export type SubtitleTimingSource =
  | "forced_alignment"
  | "estimated"
  | string;

export interface SubtitleSegment {
  index: number;
  text: string;
  start: number;
  end: number;
  words: WordTimestamp[];
  timing_source?: SubtitleTimingSource;
}

export interface SubtitleData {
  segments: SubtitleSegment[];
  style?: SubtitleStyleId | null;
  format?: string;
  total_words?: number;
  total_duration_seconds?: number;
  timing_source?: SubtitleTimingSource;
  alignment_hash?: string | null;
  file?: string;
  vtt_file?: string;
  srt_file?: string;
  ass_file?: string;
  captioned_file?: string;
  captioned_video_path?: string;
}

export interface SubtitleMeta {
  style?: SubtitleStyleId | null;
  task?: string;
  provider?: string;
  model?: string;
  timing_source?: SubtitleTimingSource;
  alignment_hash?: string | null;
  audio_file?: string | null;
  reused?: boolean;
  scenes_count?: number;
  words_count?: number;
  duration_seconds?: number;
  captioned_burned?: boolean;
  audio_remuxed?: boolean;
  audio_plan_identity_hash?: string | null;
  visual_style_id?: string | null;
  visual_style_snapshot_hash?: string | null;
  latency_seconds?: number;
  mock?: boolean;
  [key: string]: unknown;
}

export interface SubtitlesStepOutput {
  subtitles?: SubtitleData;
  style?: SubtitleStyleId | null;
  subtitles_path?: string;
  vtt_path?: string;
  srt_path?: string;
  ass_path?: string;
  captioned_video_path?: string;
  warnings?: string[];
  meta?: SubtitleMeta;
  mock?: boolean;
  [key: string]: unknown;
}


export interface ScriptContent {
  title?: string;
  hook?: string;
  narration?: string;
  claims_to_verify?: string[];
}

export interface ScriptAttemptDiagnostic {
  attempt: number;
  script: ScriptContent;
  triggering_reasons: string[];
  provider?: string;
  model?: string;
  input_tokens?: number;
  output_tokens?: number;
  reasoning_tokens?: number;
  latency_seconds?: number;
}

export interface ScriptMeta {
  prompt_version?: string;
  provider?: string;
  model?: string;
  task?: string;
  input_tokens?: number;
  output_tokens?: number;
  reasoning_tokens?: number;
  latency_seconds?: number;
  attempts?: number;
  attempts_history?: ScriptAttemptDiagnostic[];
  revision?: boolean | null;
  target_duration_seconds?: [number, number] | number[];
  target_word_count_range?: [number, number] | number[];
  estimated_duration_seconds?: number;
  [key: string]: unknown;
}

export interface ScriptStepOutput {
  script?: ScriptContent;
  warnings?: string[];
  meta?: ScriptMeta;
  [key: string]: unknown;
}

export type ImageStrategy =
  | "reuse_scene_image"
  | "reuse_previous_image"
  | "new_image"
  | string;

export type BeatTimingType =
  | "unassigned"
  | "aligned"
  | "fallback"
  | string;

export const ALLOWED_VISUAL_INTENTS = [
  "establishing",
  "action_event",
  "environmental_context",
  "mechanism_explanation",
  "human_experience",
  "detail_focus",
  "abstract_visualization",
  "narrative_resolution",
] as const;

export type VisualIntent = (typeof ALLOWED_VISUAL_INTENTS)[number];

export const VISUAL_INTENT_LABELS: Record<VisualIntent, string> = {
  establishing: "Establishing",
  action_event: "Action Event",
  environmental_context: "Environmental Context",
  mechanism_explanation: "Mechanism Explanation",
  human_experience: "Human Experience",
  detail_focus: "Detail Focus",
  abstract_visualization: "Abstract Visualization",
  narrative_resolution: "Narrative Resolution",
};

export function isValidVisualIntent(val: unknown): val is VisualIntent {
  return typeof val === "string" && (ALLOWED_VISUAL_INTENTS as readonly string[]).includes(val);
}

export function getVisualIntentLabel(intent: VisualIntent | string | null | undefined): string {
  if (!intent) return "";
  return VISUAL_INTENT_LABELS[intent as VisualIntent] || String(intent).replace(/_/g, " ");
}

export const ALLOWED_VISUAL_TECHNIQUES = [
  "cinematic_illustration",
  "physical_close_up",
  "in_scene_cue",
  "cutaway",
  "diagram",
] as const;

export type VisualTechnique = (typeof ALLOWED_VISUAL_TECHNIQUES)[number];

export const DEFAULT_VISUAL_TECHNIQUE: VisualTechnique = "cinematic_illustration";

export const VISUAL_TECHNIQUE_LABELS: Record<VisualTechnique, string> = {
  cinematic_illustration: "Cinematic Illustration",
  physical_close_up: "Physical Close-up",
  in_scene_cue: "In-scene Cue",
  cutaway: "Cutaway",
  diagram: "Diagram",
};

export function isValidVisualTechnique(val: unknown): val is VisualTechnique {
  return typeof val === "string" && (ALLOWED_VISUAL_TECHNIQUES as readonly string[]).includes(val);
}

export function getVisualTechniqueLabel(technique: VisualTechnique | string | null | undefined): string {
  if (!technique) return "";
  return VISUAL_TECHNIQUE_LABELS[technique as VisualTechnique] || String(technique).replace(/_/g, " ");
}

export const ALLOWED_BEAT_TRANSITIONS = [
  "establishing",
  "same_scene_reframe",
  "action_reaction",
  "spatial_cutaway",
  "location_change",
  "explanatory_cutaway",
  "surreal_metaphor",
  "resolution_return",
] as const;

export type BeatTransition = (typeof ALLOWED_BEAT_TRANSITIONS)[number];

export const BEAT_TRANSITION_LABELS: Record<BeatTransition, string> = {
  establishing: "Establishing",
  same_scene_reframe: "Same-scene Reframe",
  action_reaction: "Action / Reaction",
  spatial_cutaway: "Spatial Cutaway",
  location_change: "Location Change",
  explanatory_cutaway: "Explanatory Cutaway",
  surreal_metaphor: "Surreal Metaphor",
  resolution_return: "Resolution Return",
};

export function isValidBeatTransition(val: unknown): val is BeatTransition {
  return typeof val === "string" && (ALLOWED_BEAT_TRANSITIONS as readonly string[]).includes(val);
}

export function getBeatTransitionLabel(transition: BeatTransition | string | null | undefined): string {
  if (!transition) return "";
  return BEAT_TRANSITION_LABELS[transition as BeatTransition] || String(transition).replace(/_/g, " ");
}

/**
 * Canonical Camera Motion movement directions supported by the backend pipeline.
 */
export const CANONICAL_MOTION_MOVEMENTS = [
  "push_in",
  "pull_out",
  "pan_left",
  "pan_right",
  "pan_up",
  "pan_down",
  "drift",
  "static",
] as const;

export type MotionMovement = (typeof CANONICAL_MOTION_MOVEMENTS)[number];

/**
 * Canonical Camera Motion intensity levels.
 */
export const CANONICAL_MOTION_INTENSITIES = [
  "subtle",
  "moderate",
  "dramatic",
] as const;

export type MotionIntensity = (typeof CANONICAL_MOTION_INTENSITIES)[number];

/**
 * Canonical camera motion plan attached directly to a VisualBeat.
 */
export interface BeatMotionPlan {
  movement: MotionMovement;
  intensity: MotionIntensity;
  focal_x?: number | null;
  focal_y?: number | null;
}

/**
 * Validated canonical camera motion plan guaranteed to contain valid movement and intensity.
 */
export interface ValidatedBeatMotionPlan {
  movement: MotionMovement;
  intensity: MotionIntensity;
  focal_x?: number | null;
  focal_y?: number | null;
}

export function isValidMotionMovement(val: unknown): val is MotionMovement {
  return typeof val === "string" && (CANONICAL_MOTION_MOVEMENTS as readonly string[]).includes(val);
}

export function isValidMotionIntensity(val: unknown): val is MotionIntensity {
  return typeof val === "string" && (CANONICAL_MOTION_INTENSITIES as readonly string[]).includes(val);
}

export const MOTION_MOVEMENT_LABELS: Record<MotionMovement, string> = {
  push_in: "Push In (Zoom In)",
  pull_out: "Pull Out (Zoom Out)",
  pan_left: "Pan Left",
  pan_right: "Pan Right",
  pan_up: "Pan Up",
  pan_down: "Pan Down",
  drift: "Cinematic Drift",
  static: "Static Hold",
};

export const MOTION_INTENSITY_LABELS: Record<MotionIntensity, string> = {
  subtle: "Subtle",
  moderate: "Moderate",
  dramatic: "Dramatic",
};

export function getMotionMovementLabel(movement: MotionMovement | string | null | undefined): string {
  if (!movement) return "";
  return MOTION_MOVEMENT_LABELS[movement as MotionMovement] || String(movement).replace(/_/g, " ");
}

export function getMotionIntensityLabel(intensity: MotionIntensity | string | null | undefined): string {
  if (!intensity) return "";
  return MOTION_INTENSITY_LABELS[intensity as MotionIntensity] || String(intensity).replace(/_/g, " ");
}

export interface VisualBeat {
  id: string;
  scene_id?: string;
  order: number;
  narration_text: string;
  visual_intent: VisualIntent;
  visual_technique?: VisualTechnique;
  start_time?: number | null;
  end_time?: number | null;
  duration_seconds?: number | null;
  start_word_index?: number | null;
  end_word_index?: number | null;
  timing_type?: BeatTimingType;
  visual_description?: string;
  visual_purpose?: string;
  shot_type?: string;
  camera_angle?: string;
  focal_point?: string;
  image_prompt?: string;
  final_prompt?: string;
  image_strategy?: ImageStrategy;
  source_image_id?: string | null;
  entity_bindings?: EntityBindings | null;
  transition_from_previous?: BeatTransition;
  motion?: BeatMotionPlan | null;
  character_state?: Record<string, unknown> | null;
  environment_state_override?: string | null;
  continuity_intent?: string;
  [key: string]: unknown;
}

export interface StoryboardScene {
  index: number;
  narration: string;
  est_seconds: number;
  visual_intent: VisualIntent;
  visual_purpose?: string;
  environment?: string;
  uses_anchor?: boolean;
  entity_bindings?: EntityBindings | null;
  transition_from_previous?: BeatTransition;
  visual_beats?: VisualBeat[];
  start_time?: number | null;
  end_time?: number | null;
  duration_seconds?: number | null;
  [key: string]: unknown;
}

/**
 * Validated canonical VisualBeat guaranteed to contain valid canonical motion and required identifiers.
 */
export interface ValidatedVisualBeat extends VisualBeat {
  id: string;
  order: number;
  narration_text: string;
  visual_intent: VisualIntent;
  motion: ValidatedBeatMotionPlan;
}

/**
 * Validated canonical StoryboardScene containing validated visual beats.
 */
export interface ValidatedStoryboardScene extends StoryboardScene {
  visual_beats: ValidatedVisualBeat[];
}

export type StoryboardStyleSource = "channel" | "default";

export interface StoryboardData {
  visual_style: string;
  style_source: StoryboardStyleSource | string;
  scenes: StoryboardScene[];
  total_seconds: number;
  subject_anchor?: string;
  environment_anchor?: string;
  total_visual_beats?: number;
  audio_intentions?: AudioIntention[];
  resolved_audio_plan?: ResolvedAudioPlan | null;
  [key: string]: unknown;
}

/**
 * Validated canonical StoryboardData where all scenes and beats are validated.
 */
export interface ValidatedStoryboardData extends StoryboardData {
  scenes: ValidatedStoryboardScene[];
}

export interface PendingAudioPlanRegeneration {
  mode: "ai_audio_plan" | string;
  prompt?: string | null;
  force_refresh?: boolean;
  change_summary?: string | null;
  expected_audio_direction_hash?: string;
  expected_storyboard_visual_context_hash?: string;
  previous_status?: string;
  previous_audio_direction_stale?: boolean;
  requested_at?: string;
}

export interface AudioPlanRegenerateRequest {
  prompt?: string | null;
  force_refresh?: boolean;
  change_summary?: string | null;
}

export interface StoryboardMeta {
  prompt_version?: string;
  provider?: string;
  model?: string;
  task?: string;
  input_tokens?: number;
  output_tokens?: number;
  last_attempt_output_tokens?: number;
  reasoning_tokens?: number;
  latency_seconds?: number;
  attempts?: number;
  revision?: boolean | null;
  audio_direction_stale?: boolean;
  audio_plan_only?: boolean;
  audio_direction_hash?: string;
  storyboard_visual_context_hash?: string;
  audio_plan_identity_hash?: string;
  // Per-stage Visual Storyboard telemetry
  visual_storyboard_prompt_version?: string;
  visual_storyboard_provider?: string;
  visual_storyboard_model?: string;
  visual_storyboard_attempts?: number;
  visual_storyboard_input_tokens?: number;
  visual_storyboard_output_tokens?: number;
  visual_storyboard_reasoning_tokens?: number | null;
  visual_storyboard_latency_seconds?: number;
  // Canonical Dedicated AI Audio Planning decisions & telemetry
  audio_plan_outcome?: AudioPlanOutcome;
  audio_plan_music_decision?: AudioMusicDecision;
  audio_plan_sound_design_decision?: AudioSoundDesignDecision;
  audio_plan_fallback_reason?: string | null;
  audio_plan_prompt_version?: string;
  audio_plan_provider?: string;
  audio_plan_model?: string;
  audio_plan_input_tokens?: number;
  audio_plan_output_tokens?: number;
  audio_plan_reasoning_tokens?: number | null;
  audio_plan_latency_seconds?: number;
  audio_plan_attempts?: number;
  audio_plan_force_refresh?: boolean;
  audio_plan_change_summary?: string | null;
  [key: string]: unknown;
}

export interface StoryboardStepOutput {
  storyboard?: StoryboardData;
  warnings?: string[];
  meta?: StoryboardMeta;
  _pending_audio_plan_regeneration?: PendingAudioPlanRegeneration | null;
  [key: string]: unknown;
}

export interface ImageItem {
  index: number;
  id?: string;
  beat_id?: string;
  order?: number;
  source_image_id?: string | null;
  status: "ok" | "failed" | string;
  file?: string | null;
  prompt: string;
  prompt_hash: string;
  reused: boolean;
  model: string;
  size: string;
  quality: string;
  latency_seconds: number;
  est_cost_usd?: number | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  total_tokens?: number | null;
  error?: string | null;
  image_revision_id?: string;
  revisions?: ImageRevision[];
  edit_history?: { request_id?: string; feedback?: string; prompt?: string; image_revision_id?: string }[];
  reused_dependents?: string[];
  [key: string]: unknown;
}

export interface ImageRevision {
  image_revision_id: string;
  file?: string | null;
  saved_at?: string;
}

export interface ImagesData {
  items: ImageItem[];
  complete: boolean;
  [key: string]: unknown;
}

export interface ImagesMeta {
  provider?: string;
  model?: string;
  task?: string;
  images_total?: number;
  images_generated?: number;
  images_reused?: number;
  images_failed?: number;
  est_cost_usd?: number | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  total_tokens?: number | null;
  latency_seconds?: number;
  mock?: boolean;
  [key: string]: unknown;
}

export interface ImagesStepOutput {
  images?: ImagesData;
  warnings?: string[];
  meta?: ImagesMeta;
  mock?: boolean;
  [key: string]: unknown;
}

export interface VoiceoverItem {
  index: number;
  scene_index?: number;
  scene_id?: number | string;
  narration: string;
  start_time?: number;
  end_time?: number;
  duration_seconds: number;
  timing_type?: "estimated" | "aligned" | string;
  sample_rate?: number;
  voice?: string;
  speed?: number;
  latency_seconds?: number;
  status: "ok" | "failed" | string;
  reused: boolean;
  audio_hash?: string;
  error?: string | null;
  visual_beats?: VisualBeat[];
  [key: string]: unknown;
}

export interface VoiceoverData {
  continuous?: boolean;
  audio_file?: string | null;
  narration_script?: string;
  audio_hash?: string;
  items: VoiceoverItem[];
  complete: boolean;
  total_duration_seconds: number;
  error?: string | null;
  [key: string]: unknown;
}

export interface VoiceoverMeta {
  provider?: string;
  model?: string;
  task?: string;
  scenes_total?: number;
  scenes_generated?: number;
  scenes_reused?: number;
  scenes_failed?: number;
  voice?: string;
  speed?: number;
  latency_seconds?: number;
  continuous?: boolean;
  chunks_count?: number;
  inference_calls?: number;
  audio_file?: string | null;
  audio_hash?: string;
  mock?: boolean;
  [key: string]: unknown;
}

export interface VoiceoverStepOutput {
  voiceover?: VoiceoverData;
  audio_file?: string | null;
  file?: string | null;
  narration_script?: string;
  audio_hash?: string;
  duration_seconds?: number;
  warnings?: string[];
  meta?: VoiceoverMeta;
  mock?: boolean;
  error?: string | null;
  [key: string]: unknown;
}

export interface RenderAnimationItem {
  scene_index?: number;
  render_mode?: "visual_beat" | "beat" | "scene" | string;
  start_time?: number;
  end_time?: number;
  frames?: number;
  // Beat-specific fields (present when render_mode === "visual_beat" or "beat")
  beat_id?: string;
  beat_order?: number;
  beat_fallback_reason?: string | null;
  feasibility_status?: "safe_reuse" | "questionable_reuse" | "new_image_needed" | string;
  image_file?: string;
  fallback_applied?: boolean | string | null;
  fallback_reason?: string | null;
  warnings?: string[];
  // Planned motion from storyboard beat
  motion?: BeatMotionPlan;
  // Executed camera & motion telemetry
  animation_type?: string;
  focal_point?: string;
  focal_coords?: [number, number];
  start_coords?: [number, number];
  end_coords?: [number, number];
  start_scale?: number;
  end_scale?: number;
  intensity?: string;
  duration_seconds?: number;
  reasoning?: string;
  [key: string]: unknown;
}

export interface RenderData {
  video_path?: string;
  duration_seconds?: number;
  resolution?: string;
  fps?: number;
  codec?: string;
  audio_codec?: string;
  file_size_bytes?: number;
  scenes_rendered?: number;
  beats_rendered?: number;
  render_mode?: "visual_beats" | "beat" | "scene" | string;
  render_execution_mode?: "full_render" | "audio_only_remux" | string;
  remux_fallback_reason?: string | null;
  beat_fallback_reasons?: Record<number | string, string>;
  timing_source?: "aligned" | "estimated" | string;
  alignment_hash?: string | null;
  audio_source?: "mixed_soundtrack" | "continuous" | string;
  audio_file?: string | null;
  audio_mix?: AudioMixTelemetry | null;
  audio_remux?: AudioRemuxTelemetry | null;
  visual_provenance?: VisualProvenance | null;
  animations?: RenderAnimationItem[];
  [key: string]: unknown;
}

export type BeatTelemetryStatus =
  | "rendered"
  | "scene_fallback"
  | "unavailable"
  | "stale";

export interface BeatTelemetryRendered {
  status: "rendered";
  sceneIndex: number;
  beatId: string;
  beatOrder: number;
  animation: RenderAnimationItem;
  frames?: number;
  durationSeconds: number;
  startTime?: number;
  endTime?: number;
  feasibilityStatus?: string;
  fallbackApplied?: boolean | string | null;
  fallbackReason?: string | null;
  isStale: false;
}

export interface BeatTelemetrySceneFallback {
  status: "scene_fallback";
  sceneIndex: number;
  beatId: string;
  beatOrder: number;
  fallbackReason: string;
  beatFallbackReason?: string;
  animation?: RenderAnimationItem;
  sceneAnimation?: RenderAnimationItem;
  isStale: false;
}

export interface BeatTelemetryUnavailable {
  status: "unavailable";
  sceneIndex: number;
  beatId: string;
  beatOrder: number;
  reason?: string;
  isStale: false;
}

export interface BeatTelemetryStale {
  status: "stale";
  sceneIndex: number;
  beatId: string;
  beatOrder: number;
  previousStatus: "rendered" | "scene_fallback" | "unavailable";
  previousAnimation?: RenderAnimationItem;
  isStale: true;
}

export type BeatTelemetryInfo =
  | BeatTelemetryRendered
  | BeatTelemetrySceneFallback
  | BeatTelemetryUnavailable
  | BeatTelemetryStale;

export interface RenderMeta {
  task?: string;
  scenes_count?: number;
  visual_style_id?: string;
  visual_style_snapshot_hash?: string;
  audio_plan_identity_hash?: string | null;
  execution_id?: string | null;
  motion_scale?: number;
  beats_rendered?: number;
  render_mode?: string;
  render_execution_mode?: "full_render" | "audio_only_remux" | string;
  remux_fallback_reason?: string | null;
  resolution?: string;
  fps?: number;
  latency_seconds?: number;
  file_size_bytes?: number;
  audio_source?: "mixed_soundtrack" | "continuous" | string;
  audio_file?: string | null;
  timing_source?: string;
  alignment_hash?: string | null;
  alignment_reused?: boolean;
  audio_mix?: AudioMixTelemetry | null;
  audio_remux?: AudioRemuxTelemetry | null;
  [key: string]: unknown;
}

export interface RenderStepOutput {
  render?: RenderData;
  video_path?: string;
  duration_seconds?: number;
  meta?: RenderMeta;
  warnings?: string[];
  _pending_audio_regeneration?: PendingAudioRegeneration | null;
  [key: string]: unknown;
}


/**
 * Maximum character limit for channel visual style / style prompt / visual direction.
 */
export const MAX_VISUAL_STYLE_LENGTH = 2000;

/**
 * Warning threshold when the user is approaching the character limit (99% / 20 characters before limit).
 */
export const VISUAL_STYLE_WARNING_THRESHOLD = 1980;

/**
 * Validates style prompt / visual direction length.
 * Returns null if valid, or an error message string if invalid (> 2,000 characters).
 */
export function validateVisualStyleLength(val: string | null | undefined): string | null {
  if (val && val.length > MAX_VISUAL_STYLE_LENGTH) {
    return `Style prompt / visual direction cannot exceed 2,000 characters (current: ${val.length.toLocaleString()}).`;
  }
  return null;
}

/**
 * Safely extracts the channel's custom visual_style string from its settings object.
 * Returns null if settings is missing, not an object, or visual_style is empty/whitespace.
 */
export function getChannelVisualStyle(settings: unknown): string | null {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    return null;
  }
  const val = (settings as Record<string, unknown>).visual_style;
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

export interface ApiValidationError {
  loc: (string | number)[];
  msg: string;
  type?: string;
}

export interface ApiErrorResponse {
  detail?: string | ApiValidationError[];
}

// ============================================================================
// Creative Direction & Video Director Types (Phase 1)
// ============================================================================

export type HumanPresence = "none" | "contextual" | "single" | "ensemble";

export const HUMAN_PRESENCE_LABELS: Record<HumanPresence, string> = {
  none: "No Humans",
  contextual: "Contextual Humans",
  single: "Single Protagonist",
  ensemble: "Recurring Ensemble",
};

export function getHumanPresenceLabel(presence: HumanPresence | string | null | undefined): string {
  if (!presence) return "No Humans";
  return HUMAN_PRESENCE_LABELS[presence as HumanPresence] || String(presence);
}

export interface ProtagonistConfig {
  human_presence: HumanPresence;
  archetype_summary?: string | null;
}

export interface NarrativeStage {
  stage_name: string;
  description: string;
  stage_goal?: string;
  story_beat_goal?: string;
  pacing?: string;
  emotional_target?: string;
  intellectual_target?: string;
  target_beat_percentage?: number;
  percentage_allocation?: number;
  [key: string]: unknown;
}

export interface NarrativePlan {
  narrative_perspective?: string;
  opening_situation?: string;
  opening_approach?: string;
  information_revelation_strategy?: string;
  story_progression?: NarrativeStage[];
  stages?: NarrativeStage[];
  audience_takeaway?: string;
  resolution_payoff?: string;
  archetype?: string;
  [key: string]: unknown;
}

export interface CreativeDirectionOutput {
  format_archetype: string;
  storytelling_angle: string;
  central_thesis: string;
  tone: string;
  protagonist_config: ProtagonistConfig;
  creative_constraints?: string[];
  recommended_duration_seconds?: number;
  resolved_target_duration?: number;
  duration_rationale?: string;
  narrative_plan?: NarrativePlan | null;
}

export const FORMAT_ARCHETYPE_LABELS: Record<string, string> = {
  experiential_history: "Experiential History",
  mystery_investigation: "Mystery Investigation",
  character_journey: "Character Journey",
  everyday_curiosity: "Everyday Curiosity",
  scientific_discovery: "Scientific Discovery",
  cause_and_effect: "Cause and Effect",
  direct_explanation: "Direct Explanation",
  explainer_myth_bust: "Explainer / Myth Bust",
  narrative_story: "Narrative Story",
};

export function getFormatArchetypeLabel(archetype?: string | null): string {
  if (!archetype) return "";
  return FORMAT_ARCHETYPE_LABELS[archetype] || archetype.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export interface CreativeDirectionStepOutput {
  creative_direction?: CreativeDirectionOutput;
  warnings?: string[];
  meta?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface CreativeGenerationMeta {
  generation_id?: string;
  provider?: string;
  model?: string;
  reasoning_effort?: string | null;
  prompt_version?: string;
  input_tokens?: number | null;
  output_tokens?: number | null;
  reasoning_tokens?: number | null;
  latency_seconds?: number;
  attempts?: number;
  duration_mode?: VideoDurationMode;
  target_duration_seconds?: number | null;
  estimated_duration_seconds?: number;
  resolved_duration_seconds?: number;
  voice_speed?: number;
  validation_status?: string;
  [key: string]: unknown;
}

export interface CreativePackageOutput {
  script: ScriptContent;
  creative_direction: CreativeDirectionOutput;
  warnings?: string[];
  meta?: CreativeGenerationMeta;
  [key: string]: unknown;
}

export interface CharacterEntity {
  id: string;
  name: string;
  role: string;
  visual_anchor: string;
  apparel_anchor: string;
  forbidden_mutations?: string[];
}

export type EnvironmentType =
  | "exterior"
  | "interior"
  | "atmospheric"
  | "macro_surface"
  | "conceptual_void";

export const ENVIRONMENT_TYPE_LABELS: Record<EnvironmentType, string> = {
  exterior: "Exterior",
  interior: "Interior",
  atmospheric: "Atmospheric",
  macro_surface: "Macro Surface",
  conceptual_void: "Conceptual Void",
};

export function getEnvironmentTypeLabel(type: EnvironmentType | string | null | undefined): string {
  if (!type) return "Exterior";
  return ENVIRONMENT_TYPE_LABELS[type as EnvironmentType] || String(type).replace(/_/g, " ");
}

export interface EnvironmentEntity {
  id: string;
  name: string;
  spatial_layout: string;
  lighting_setup: string;
  persistent_props?: string[];
  surface_colors?: string;
  time_of_day?: string;
  environment_type?: EnvironmentType;
}

export interface ObjectEntity {
  id: string;
  name: string;
  visual_description: string;
  material_and_finish: string;
}

export interface ConceptEntity {
  id: string;
  name: string;
  concept_explained: string;
  visual_analogy: string;
  graphical_elements?: string[];
}

export interface EntityCatalog {
  characters?: CharacterEntity[];
  environments?: EnvironmentEntity[];
  objects?: ObjectEntity[];
  concepts?: ConceptEntity[];
}

export interface ArtDirection {
  style_family: string;
  rendering_engine_flavor?: string;
  primary_palette_hex?: string[];
  negative_prompt_tokens?: string;
  lighting_philosophy?: string;
  rendering_texture?: string;
  negative_anchors?: string[];
}

export interface CinematographyProfile {
  aspect_ratio: string;
  subject_safe_zone: string;
  caption_safe_zone: string;
}

// ============================================================================
// Canonical Audio Direction, Intentions, Resolution, Mixing & Remux (Phase 3C-3E)
// ============================================================================

export type AudioAssetType = "music" | "ambience" | "sfx";
export type AudioBus = "narration" | "music" | "ambience" | "sfx";
export type AudioEnergy = "low" | "medium" | "high";
export type AudioProminence = "background" | "subtle" | "moderate" | "featured";

export type TimingAnchorKind =
  | "entire_video"
  | "narrative_section"
  | "scene_start"
  | "scene_duration"
  | "beat_start"
  | "beat_duration"
  | "narration_phrase";

export type PlaybackBehavior =
  | "one_shot"
  | "partial_excerpt"
  | "continuous"
  | "loop_or_extend"
  | "repeated_events"
  | "silence";

export type DurationMode = "natural" | "match_anchor" | "bounded_seconds";

export type ResolutionStatus =
  | "resolved"
  | "unresolved_no_match"
  | "unresolved_context_incompatible"
  | "unresolved_no_verified_region"
  | "unresolved_asset_unavailable"
  | "omitted_silence";

export type LoopStrategy = "none" | "crossfade_loop" | "shorter_playback";
export type SourceRegionKind = "full_asset" | "verified_region" | "continuous_excerpt";
export type RegionVerificationStatus = "verified" | "technical_candidate" | "unverified";

export type AudioMusicDecision =
  | "use_video_bible_music"
  | "custom_music"
  | "omit_music";

export type AudioSoundDesignDecision =
  | "planned_cues"
  | "music_only"
  | "intentional_silence";

export type AudioPlanOutcome =
  | "planned"
  | "intentional_silence"
  | "music_only"
  | "degraded_fallback";

export interface MusicCueDirection {
  section: string;
  description: string;
  moods: string[];
  energy: AudioEnergy;
  musical_characteristics: string[];
  prominence: AudioProminence;
  allow_creative_substitution: boolean;
}

export interface AudioDirection {
  voice_identifier: string;
  default_speech_speed: number;
  use_background_music: boolean;
  music_cues: MusicCueDirection[];
  ambience_approach: string;
  sound_design_preferences: string;
  context_constraints: string[];
}

export interface AudioTimingAnchor {
  kind: TimingAnchorKind;
  scene_index?: number | null;
  end_scene_index?: number | null;
  beat_id?: string | null;
  narration_phrase?: string | null;
  phrase_occurrence?: number;
  offset_seconds?: number;
}

export interface AudioPlaybackIntent {
  behavior: PlaybackBehavior;
  duration_mode: DurationMode;
  target_duration_seconds?: number | null;
  preserve_transient_decay: boolean;
  allow_looping: boolean;
  repeat_count?: number | null;
  repeat_motivation?: string | null;
  repeat_anchors?: AudioTimingAnchor[];
  fade_in_seconds?: number | null;
  fade_out_seconds?: number | null;
  crossfade_seconds?: number | null;
}

export interface AudioIntention {
  intention_id: string;
  asset_type: AudioAssetType;
  description: string;
  identity_tags: string[];
  moods: string[];
  environments: string[];
  events: string[];
  energy?: AudioEnergy | null;
  narrative_purpose: string;
  anchor: AudioTimingAnchor;
  playback: AudioPlaybackIntent;
  prominence: AudioProminence;
  allow_creative_substitution: boolean;
  context_constraints: string[];
}

export interface SourceRegionSelection {
  start_sec: number;
  end_sec: number;
  region_kind: SourceRegionKind;
  verification_status: RegionVerificationStatus;
  notes?: string | null;
}

export interface ResolvedPlaybackPlan {
  behavior: PlaybackBehavior;
  duration_mode: DurationMode;
  source_region?: SourceRegionSelection | null;
  intended_duration_seconds?: number | null;
  loop_strategy: LoopStrategy;
  loop_verified: boolean;
  preserve_transient_decay: boolean;
  repeat_count?: number | null;
  repeat_anchors?: AudioTimingAnchor[];
  fade_in_seconds: number;
  fade_out_seconds: number;
  crossfade_seconds?: number | null;
  prominence: AudioProminence;
}

export interface ResolvedAssetSummary {
  id: string;
  name: string;
  description: string;
  asset_type: AudioAssetType;
  duration_seconds: number;
  license_id: string;
  source_provider: string;
  creator?: string | null;
  commercial_use_allowed: boolean;
  attribution_required: boolean;
  attribution_text?: string | null;
  eligible_for_production: boolean;
  preview_url: string;
}

export interface AudioLibraryRegionOut {
  start_sec: number;
  end_sec: number;
  description?: string | null;
  event_identity?: string | null;
  quality_limitations: string[];
  verification_status: RegionVerificationStatus | string;
}

export interface AudioLibraryLoopPointsOut {
  start_sec: number;
  end_sec: number;
}

export interface AudioLibraryLoudnessOut {
  integrated_lufs?: number | null;
  true_peak_dbtp?: number | null;
  sample_peak_dbfs?: number | null;
  rms_dbfs?: number | null;
}

export interface AudioLibraryLicenseOut {
  source_provider: string;
  original_asset_id?: string | null;
  source_url?: string | null;
  creator?: string | null;
  license_id: string;
  license_url?: string | null;
  commercial_use_allowed: boolean;
  attribution_required: boolean;
  attribution_text?: string | null;
  verification_status: string;
  verification_date?: string | null;
  license_evidence?: string | null;
}

export interface AudioLibraryAssetOut {
  id: string;
  name: string;
  description: string;
  asset_type: AudioAssetType;
  tags: string[];
  moods: string[];
  environments: string[];
  events: string[];
  energy?: string | null;
  creative_uses: string[];
  duration_seconds: number;
  format: string;
  sample_rate: number;
  channels: number;
  file_size_bytes: number;
  checksum: string;
  loudness?: AudioLibraryLoudnessOut | null;
  loop_suitable: boolean;
  loop_verified: boolean;
  loop_points?: AudioLibraryLoopPointsOut | null;
  usable_regions: AudioLibraryRegionOut[];
  quality_notes: string[];
  license: AudioLibraryLicenseOut;
  eligible_for_production: boolean;
  exclusion_reason?: string | null;
  available_on_disk: boolean;
  preview_url: string;
}

export interface AudioLibraryListOut {
  total: number;
  eligible_count: number;
  excluded_count: number;
  auto_discovery_enabled: boolean;
  items: AudioLibraryAssetOut[];
}

export interface AudioLibraryListParams {
  q?: string;
  asset_type?: AudioAssetType;
  eligible_only?: boolean;
  mood?: string;
  environment?: string;
  tag?: string;
  loop_suitable?: boolean;
  ids?: string[];
  limit?: number;
  offset?: number;
}

export interface ResolvedAudioItem {
  intention: AudioIntention;
  status: ResolutionStatus;
  selected_asset_id?: string | null;
  selected_asset_path?: string | null;
  selected_asset_checksum?: string | null;
  selected_asset_duration_seconds?: number | null;
  selected_asset_summary?: ResolvedAssetSummary | null;
  selection_rationale: string;
  match_score?: number | null;
  used_creative_substitution: boolean;
  playback_plan?: ResolvedPlaybackPlan | null;
  quality_warnings: string[];
  unresolved_reason?: string | null;
  discovery_attempted: boolean;
  discovery_note?: string | null;
  reused_previous_selection: boolean;
}

export interface ResolvedAudioPlan {
  schema_version: number;
  resolution_mode: "local_only" | "local_first_no_provider" | string;
  auto_discovery_enabled: boolean;
  intentional_silence?: boolean;
  resolved_at: string;
  context_constraints: string[];
  items: ResolvedAudioItem[];
  warnings: string[];
}

export type AudioMixStatus =
  | "mixed"
  | "narration_only"
  | "intentionally_silent"
  | "fallback_narration_only";

export type AudioOutcomeCode =
  | "mixed_soundtrack"
  | "partial_audio_resolution"
  | "intentional_narration_only"
  | "no_audio_plan"
  | "unresolved_requested_audio"
  | "timeline_or_processing_omitted"
  | "mixing_failure_fallback";

export type AudioLevelMetricKind =
  | "processed_lufs"
  | "processed_rms"
  | "processed_peak_est";

export type ProcessingOmissionReason =
  | "intentionally_silent"
  | "unresolved_in_plan"
  | "asset_integrity_failed"
  | "asset_ineligible"
  | "missing_alignment"
  | "anchor_not_found"
  | "phrase_occurrence_not_found"
  | "ambiguous_repeat_anchors"
  | "out_of_timeline_bounds"
  | "transient_clipped_by_end_boundary"
  | "invalid_source_region"
  | "zero_length_interval"
  | "asset_not_found"
  | "unsafe_path"
  | "invalid_timeline_parameters"
  | "invalid_loop_plan"
  | "corrupted_or_unsupported_audio"
  | "ffmpeg_processing_failed"
  | "ffmpeg_timeout"
  | "transient_unsafe_end_truncation"
  | "unexpected_truncation_or_silence";

export interface AudioStreamMeasurements {
  duration_seconds: number;
  sample_count: number;
  sample_rate: number;
  channels: number;
  integrated_lufs?: number | null;
  loudness_range_lu?: number | null;
  rms_dbfs?: number | null;
  sample_peak_dbfs?: number | null;
  sample_peak_per_channel_dbfs?: (number | null)[];
  true_peak_dbtp?: number | null;
  true_peak_per_channel_dbtp?: (number | null)[];
  is_effectively_silent?: boolean;
}

export interface ClipGainDecision {
  placement_id: string;
  bus: AudioAssetType;
  asset_id: string;
  asset_checksum: string;
  prominence: AudioProminence;
  level_metric: AudioLevelMetricKind;
  measured_level_db: number;
  target_level_db: number;
  max_concurrent_on_bus: number;
  overlap_attenuation_db: number;
  applied_gain_db: number;
  headroom_clamped: boolean;
  boost_clamped: boolean;
}

export interface DuckingParameters {
  enabled: boolean;
  threshold_linear: number;
  music_ratio: number;
  music_attack_ms: number;
  music_release_ms: number;
  ambience_ratio: number;
  ambience_attack_ms: number;
  ambience_release_ms: number;
  sfx_strategy: string;
}

export interface BusTelemetry {
  bus: AudioBus;
  contribution_count: number;
  max_concurrent_layers: number;
  pre_duck_measurements?: AudioStreamMeasurements | null;
  post_duck_measurements?: AudioStreamMeasurements | null;
}

export interface ProcessingOmission {
  placement_id: string;
  intention_id: string;
  occurrence_id?: string | null;
  reason_code: ProcessingOmissionReason | string;
  reason: string;
}

export interface ExecutedAudioPlacement {
  placement_id: string;
  intention_id: string;
  occurrence_id?: string | null;
  occurrence_index?: number | null;
  asset_id?: string | null;
  category?: AudioBus | null;
  status: "mixed" | "omitted";
  omission_reason_code?: string | null;
  omission_reason?: string | null;
  timeline_start_seconds?: number | null;
  timeline_end_seconds?: number | null;
  source_start_seconds?: number | null;
  source_end_seconds?: number | null;
  playback_behavior?: PlaybackBehavior | null;
  loop_applied: boolean;
  loop_cycles: number;
  loop_verified: boolean;
  applied_gain_db?: number | null;
  prominence?: AudioProminence | null;
}

export interface ExecutedAudioTimeline {
  schema_version: number;
  status: AudioMixStatus;
  outcome_code?: AudioOutcomeCode | null;
  outcome_summary?: string | null;
  narration_duration_seconds: number;
  output_video_duration_seconds: number;
  planned_count: number;
  resolved_count: number;
  processed_count: number;
  mixed_count: number;
  omitted_count: number;
  fallback_used: boolean;
  fallback_reason?: string | null;
  placements: ExecutedAudioPlacement[];
}

export interface AudioMixTelemetry {
  schema_version?: number;
  status: AudioMixStatus;
  outcome_code?: AudioOutcomeCode | null;
  outcome_summary?: string | null;
  narration_duration_seconds?: number;
  output_video_duration_seconds?: number;
  output_total_samples?: number;
  sample_rate?: number;
  channels?: number;
  planned_count: number;
  resolved_count?: number;
  processed_count: number;
  mixed_count: number;
  omitted_count: number;
  mixed_asset_ids?: string[];
  mixed_asset_checksums?: Record<string, string>;
  narration_gain_db?: number;
  master_trim_db?: number;
  ducking?: DuckingParameters;
  clip_gains?: ClipGainDecision[];
  omissions?: ProcessingOmission[];
  executed_timeline?: ExecutedAudioTimeline | null;
  narration_measurements?: AudioStreamMeasurements;
  bus_measurements?: Record<string, BusTelemetry>;
  pre_master_measurements?: AudioStreamMeasurements | null;
  final_pcm_measurements?: AudioStreamMeasurements;
  final_encoded_measurements?: AudioStreamMeasurements | null;
  sample_count_verified?: boolean;
  duration_error_samples?: number;
  fallback_used: boolean;
  fallback_reason?: string | null;
  mixing_elapsed_seconds?: number;
  warnings?: string[];
}

export type AudioRegenerationMode = "remix" | "re_resolve" | "update_intentions";

export interface AudioRegenerateRequest {
  mode: AudioRegenerationMode;
  audio_intentions?: AudioIntention[] | null;
  force_refresh?: boolean;
  change_summary?: string | null;
}

export interface PendingAudioRegeneration {
  mode: AudioRegenerationMode;
  strict_audio_only: boolean;
  audio_plan_identity_hash?: string | null;
  requested_at?: string;
}

export interface AudioRemuxTelemetry {
  execution_mode: "audio_only_remux" | string;
  regeneration_mode: AudioRegenerationMode;
  audio_plan_identity_hash: string;
  visual_render_identity_hash: string;
  reused_uncaptioned_source_sha256: string;
  video_stream_preserved: boolean;
  reused_captioned: boolean;
  reused_captioned_source_sha256?: string | null;
  captioned_video_stream_preserved?: boolean | null;
  captioned_audio_stream_identical?: boolean | null;
  captioned_skip_reason?: string | null;
  captioned_video_path?: string | null;
  encoded_audio_stream_hash: string;
  aac_correction_applied_db: number;
  aac_encode_attempts: number;
  aac_peak_within_ceiling?: boolean;
  aac_remaining_overshoot_db?: number;
  remux_elapsed_seconds: number;
  warnings: string[];
}

export interface VisualProvenance {
  visual_content_hash?: string;
  narration_identity_hash?: string;
  frame_allocation_hash?: string;
  visual_render_identity_hash?: string;
  uncaptioned_video_path?: string;
  uncaptioned_file_sha256?: string;
  uncaptioned_video_stream_hash?: string;
  captioned_video_path?: string;
  captioned_file_sha256?: string;
  subtitle_visual_identity_hash?: string;
  expected_video_duration_seconds?: number;
  target_fps?: number;
  [key: string]: unknown;
}

export interface SubtitleProfile {
  font_family: string;
  font_size_pt: number;
  primary_color_hex: string;
  highlight_color_hex: string;
  margin_vertical_px: number;
}

export interface VideoBibleOutput {
  bible_id: string;
  topic_summary: string;
  entities?: EntityCatalog;
  art_direction?: ArtDirection;
  cinematography?: CinematographyProfile;
  audio_direction?: AudioDirection;
  subtitle_direction?: SubtitleProfile;
}

export interface VideoBibleStepOutput {
  video_bible?: VideoBibleOutput;
  warnings?: string[];
  meta?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface EntityBindings {
  character_id?: string | null;
  secondary_character_ids?: string[];
  environment_id?: string | null;
  object_ids?: string[];
  machine_ids?: string[];
  concept_id?: string | null;
  [key: string]: unknown;
}

export interface CharacterState {
  pose_description: string;
  expression_description: string;
  action_in_progress: string;
}

export interface StoryboardBeat {
  beat_id: string;
  scene_index: number;
  order: number;
  narration_slice: string;
  duration_est_seconds: number;
  visual_intent: VisualIntent;
  visual_technique?: VisualTechnique;
  entity_bindings: EntityBindings;
  transition_from_previous?: BeatTransition;
  continuity_intent?: string;
  motion?: BeatMotionPlan | null;
  character_state?: CharacterState | null;
  environment_state_override?: string | null;
  final_prompt?: string | null;
}

/** Optional YouTube title ideas, description and tags for a video. */
export interface PublishDetails {
  /** Best first. */
  titles: { text: string; score: number; reason: string }[];
  description: string;
  tags: string[];
  created_at: string;
}

export interface PublishDetailsOut {
  status: "idle" | "working" | "failed";
  error: string | null;
  /** False until the video has a finished script. */
  can_create: boolean;
  /** The script changed after these were made. */
  outdated: boolean;
  details: PublishDetails | null;
}

/** One page of a channel's videos */
export interface VideoListOut {
  items: VideoSummary[];
  /** Videos matching the search and status filter */
  total: number;
  /** The page returned: the last one when a later page was asked for */
  page: number;
  page_count: number;
  /** All videos in the channel, whatever the filters */
  status_counts: Record<string, number>;
}
