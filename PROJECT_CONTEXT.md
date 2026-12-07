# Shorts Studio Frontend — Project Context & Architecture

## Overview

Shorts Studio Frontend is a Next.js 16 (React 19) + Tailwind CSS web application providing an automated studio interface for vertical short-form video creation (YouTube Shorts, Instagram Reels, TikTok).

The frontend interfaces with the Shorts Studio FastAPI backend through a deterministic 6-step pipeline:
```
creative_direction → script → storyboard → images → voiceover → render → subtitles
```

---

## Phase 1D: Storytelling & Adaptive Duration Architecture

### 1. Video Creation Duration Controls (`src/app/channels/[id]/page.tsx`)

The Create Video modal supports two storytelling duration modes:

- **Automatic Mode (Default)**:
  - AI determines the optimal storytelling duration (30s – 180s) based on topic depth, information revelation strategy, and scene density.
  - Submits payload: `{ duration_mode: "auto", target_duration: null }`.
- **Custom Target Duration Mode**:
  - Allows creators to select approximate duration targets within `[30, 180]` seconds.
  - Preset quick-select pills: `30s`, `45s`, `60s`, `90s`, `120s`, `180s` (`DURATION_PRESETS`).
  - Fine-grained integer number input and slider `[30, 180]`.
  - Submits payload: `{ duration_mode: "manual", target_duration: integer }`.
- **Storytelling Guidance Disclaimer**:
  - The UI clearly communicates that duration is an approximate storytelling guidance target for pacing and script structure, not an exact rendered video length.
- **State Preservation**:
  - Switching between Auto and Manual modes preserves the selected duration number.
  - Reset logic clears form state cleanly on modal close and successful creation.
  - Mandatory visual style selection (`visual_style_id`) is strictly preserved.

### 2. Creative Direction Review UI (`src/components/CreativeDirectionOutputView.tsx`)

Displays the authoritative storytelling plan and duration strategy generated in Creative Direction:

- **Storytelling Archetype**:
  - Displays formatted badge (`getFormatArchetypeLabel`) for canonical archetypes (e.g. Experiential History, Mystery Investigation, Character Journey, Everyday Curiosity, Scientific Discovery, Cause and Effect, Direct Explanation, Explainer / Myth Bust, Narrative Story).
- **Adaptive Duration Strategy Card**:
  - Displays resolved storytelling target duration (`resolved_target_duration` or `recommended_duration_seconds`).
  - Displays duration rationale (`duration_rationale`) explaining the storytelling budget.
  - Displays requested mode/target context (`durationMode`, `requestedDuration`).
  - If output is stale, marks the section with a prominent `Stale / Pending Rerun` warning badge.
- **Storytelling Narrative Plan**:
  - Vantage Point / Perspective (`narrative_perspective`).
  - Information Revelation Strategy (`information_revelation_strategy`).
  - Opening Situation / Cold Open Hook (`opening_situation` or `opening_approach`).
  - **Ordered Narrative Stages**:
    - Stage name and sequence index.
    - Narrative pacing badge (e.g. `pacing: "deliberate"`).
    - Storytelling focus allocation pill (`~X% narrative share`), clearly labeled as pacing guidance rather than rendered timestamps.
    - Narrative action description (`description`).
    - Stage goal (`stage_goal` / `story_beat_goal`).
    - Emotional or intellectual targets (`emotional_target` / `intellectual_target`).
  - Audience Takeaway (`audience_takeaway`) and Resolution Payoff (`resolution_payoff`).
- **Phase 1A–1C Protections Preserved**:
  - Protagonist configuration and human presence badge.
  - Frozen visual style snapshot (`visual_style_snapshot`).
  - Creative constraints list.
  - Obsolete `visual_genre` remains completely omitted.

### 3. Duration Lifecycle Breakdown (`src/app/videos/[id]/page.tsx`)

The video detail page header features a four-tier duration lifecycle indicator:

1. **Requested Duration**: Displays requested configuration (`Auto (AI-determined)` or `${target}s (Manual)`).
2. **Resolved Storytelling Target**: Displays canonical resolved duration from `creative_direction.resolved_target_duration`.
   - Only shown when Creative Direction step is `done` and not `stale`.
   - When CD is running: displays `Resolving...`.
   - When CD is stale: displays `Pending Rerun` (never presents outdated output as authoritative).
   - When CD is pending: displays `Awaiting CD` (never invents false defaults).
3. **Estimated Narration Duration**: Displays estimated script duration from `storyboard.total_seconds` once storyboard generation completes.
4. **Actual Generated Duration**: Displays exact final duration from `render.duration_seconds` (or fallback `voiceover.total_duration_seconds`) once rendered.

---

## Phase 1D.7: Schema Simplification & Frontend Synchronization

### 1. Creative Direction Simplification (`src/lib/types.ts`, `src/components/CreativeDirectionOutputView.tsx`)

- **Removal of `emotional_progression`**:
  - Completely removed `emotional_progression` field and obsolete `EmotionalBeat` type.
  - Removed all emotional progression timeline badges, beat phase indicators, and graphs from the UI.
- **Support for Empty `creative_constraints`**:
  - `creative_constraints` explicitly supports empty arrays (`[]`) without rendering empty boxes or throwing errors.
- **Six Canonical `narrative_plan` Fields**:
  - `narrative_perspective`: Vantage point / storyteller perspective.
  - `opening_situation`: Concrete curiosity hook or cold open situation.
  - `information_revelation_strategy`: Strategy for information reveal across the short.
  - `story_progression`: Ordered list of `NarrativeStage` beats (`stage_name`, `description`).
  - `audience_takeaway`: Intended emotional or intellectual takeaway.
  - `resolution_payoff`: Natural payoff answering the opening curiosity.
- **Preserved Direction Fields**:
  - `format_archetype`, `storytelling_angle`, `central_thesis`, `tone`, and `protagonist_config` (`human_presence`, `archetype_summary`).
  - `recommended_duration_seconds`, `resolved_target_duration`, and `duration_rationale`.

### 2. Script Schema Simplification (`src/lib/types.ts`, `src/components/ScriptOutputView.tsx`)

- **Removal of `angle`**:
  - Completely removed `angle` from `ScriptContent` types, component state, parsing, and UI.
- **Removal of `hashtags`**:
  - Completely removed `hashtags` from `ScriptContent` types, component state, and UI.
- **Optional & Empty `claims_to_verify` Support**:
  - `claims_to_verify` is treated as an optional array (`claims_to_verify?: string[]`), cleanly handling empty arrays (`[]`) and omitted values without UI artifacts.
- **Authoritative Narration Preservation**:
  - Script view preserves `title`, `hook`, and `narration` with full inline editing capability.
  - No arbitrary hook length or sentence-length restrictions are imposed in the frontend.

### 3. Diagnostic Metadata Isolation

- Backend `attempts_history` metadata stores rejected generation attempts with triggering technical reasons and telemetry for auditing.
- Frontend script parsing guarantees that rejected diagnostic drafts in `meta.attempts_history` are strictly isolated and never displayed or edited as authoritative narration.

---

## Phase 1E: Adaptive Multi-Beat & Canonical Visual Beat Architecture

### 1. Canonical Visual Beats as Shot Source of Truth (`src/lib/types.ts`)

- **Visual Beats as Canonical Shots**:
  - `VisualBeat` is the canonical model for visual shots, encompassing: `id`, `scene_id`, `order`, `narration_text`, `visual_intent`, `visual_technique`, `visual_description`, `image_prompt`, `final_prompt`, `shot_type`, `camera_angle`, `focal_point`, `image_strategy`, `source_image_id`, `timing_type`, `start_time`, `end_time`, `duration_seconds`, `entity_bindings`, `transition_from_previous`, `camera`, `character_state`, `environment_state_override`, and `continuity_intent`.
- **Scene-Level Shot Field Deprecation**:
  - Removed mandatory scene-level shot-specific fields (`image_prompt`, `shot_type`, `camera_angle`, `focal_point`, `visual_technique`, `final_prompt`).
  - Narrative scenes function strictly as narrative containers: `index`, `narration` (shared story context), `est_seconds`, `visual_intent`, `visual_purpose`, `environment`, `uses_anchor`, `entity_bindings`, `transition_from_previous`, `animation`, and `visual_beats`.
- **No Synthesized Beats & Strict Validation (`src/lib/storyboard.ts`)**:
  - `parseAndValidateStoryboard` no longer rejects scenes lacking scene-level `image_prompt` or `shot_type`.
  - When a scene lacks visual beats, the parser never synthesizes fake or dummy beats.
  - Variable beat counts (single-beat, multi-beat, 3+ beats per scene) are fully supported without fixed limits.

### 2. Beat-Level UI & Immutable Editing (`src/components/VisualBeatCard.tsx`, `src/components/StoryboardOutputView.tsx`)

- **Narrative Scenes as Group Containers**:
  - Narrative scenes are displayed as structural groupings containing their sequential visual beats.
  - Shows shared scene context: scene narration, environment tags, entity bindings, and overall scene duration.
- **Beat Presentation**:
  - Each visual beat displays its spoken narration fragment, visual description, prompt, camera attributes (`shot_type`, `camera_angle`, `focal_point`), visual intent, visual technique, entity bindings, and explicit reuse source.
  - Clearly distinguishes estimated beat duration (`Estimated Pacing`) from executed / aligned timing (`🎯 Aligned Audio` or `🎬 Executed Render`).
- **Beat-Level Editing (`updateBeatInScene`)**:
  - Shot editing controls are located directly at the visual beat level.
  - Creators can edit a beat's narration fragment, visual description, image prompt, shot type, camera angle, focal point, visual intent (8 canonical presets), and visual technique (5 canonical presets).
  - Immutably updates ONLY the target beat within `scene.visual_beats`, guaranteeing that sibling beats, beat ordering, beat ID, and shared scene context remain untouched.

### 3. Images & Render Output Beat Integration (`src/components/ImagesOutputView.tsx`, `src/components/RenderOutputView.tsx`)

- **Exact Beat Identity for Generated Images**:
  - `ImageItem` preserves `id`, `beat_id`, `order`, and `source_image_id`.
  - Multiple image items sharing the same parent scene index are associated with their specific visual beat, avoiding overwriting sibling beat images.
- **All Beat Images Displayed in Scenes**:
  - `ImagesOutputView` renders portrait cards for all generated beat images within their corresponding scenes.
  - Each image card is identified by its exact beat label (e.g. `Scene 1 • Beat #1`, `Scene 1 • Beat #2`).
- **Explicit Image Reuse**:
  - Image reuse (`source_image_id`, `reused: true`) is explicitly identified with reuse badges linking to the referenced source image.
  - `resolveBeatImageSource` and `resolveStoryboardBeatImages` resolve beat images by matching exact beat identity first, source image reference second, sibling order third, and scene index as a fallback.
- **Render Telemetry & Multi-Beat Timeline**:
  - Render telemetry accurately maps executed animations and fallbacks to specific beat IDs.
  - `RenderOutputView` displays rendered beats count (`X beats`) in summary statistics.

---

## Phase 1A–1C Contract Alignment Summary

- **Visual Styles**: Three canonical catalog presets (`legacy_default`, `stickman_tactical_explainer`, `stylized_2d_narrative`). Mandatory selection on video creation. Single source of truth is the frozen snapshot `visual_style_snapshot`.
- **Visual Genre**: Completely removed from frontend types, displays, and API models.
- **Visual Intents**: Exactly eight canonical values (`establishing`, `action_event`, `environmental_context`, `mechanism_explanation`, `human_experience`, `detail_focus`, `abstract_visualization`, `narrative_resolution`).
- **Visual Techniques**: Strict union of five canonical values (`cinematic_illustration`, `physical_close_up`, `in_scene_cue`, `cutaway`, `diagram`) with human-readable labels.
- **Transitions**: Supported transitions include `none`, `fade`, `dissolve`, `wipe`, `cross_fade`, and `spatial_cutaway`.
- **Continuous Voiceover**: Single unified audio stream (`GET /videos/{video_id}/audio`), no per-scene audio file endpoints.

---

## Phase 1E: Final Production Contract Corrections

### 1. Exact Beat Image Retrieval (`GET /videos/{video_id}/images/beats/{beat_id}`)
- **Backend Endpoint Synchronization**:
  - Implemented `api.videos.getBeatImageBlob(videoId, beatId, signal)` in `src/lib/api.ts` connecting to `GET /api/videos/{video_id}/images/beats/{beat_id}`.
  - Updated `AuthenticatedImage` and `useAuthenticatedImage` to support `beatId?: string`.
  - When `beatId` is provided, TanStack Query uses exact cache key `["beat-image", videoId, cleanBeatId, promptHash, invalidationVersion]` and strictly isolates the query from legacy scene index caching.
  - Removed scene-index fallback from beat image resolution: `resolveBeatImageSource` guarantees that individual beats never claim the parent scene anchor image or a sibling beat's image when an image is missing or failed.
  - Sibling beats within the same scene display their own distinct images without crosstalk.
  - Explicit reuse via `source_image_id` resolves to the referenced source beat or scene image item.
  - Previews in `ImagePreviewModal` load the exact beat image asset using `beatId`.

### 2. Authoritative Narration Protection
- **Script Step as Sole Authority**:
  - Spoken narration is strictly owned by the Script step.
  - Removed narration editing controls, textareas, and save handlers from `VisualBeatCard.tsx` and `StoryboardOutputView.tsx`.
  - Spoken scene narration and beat narration fragments are displayed as read-only context with copy utilities.
  - Visual beat edits (`updateBeatInScene`) modify only visual descriptions, prompts, framing, camera attributes, and visual intents/techniques, preserving authoritative narration fragments verbatim.

### 3. Strict Invalid Storyboard Handling
- **No Silent Filtering or Synthetic Beat Fallback**:
  - Removed silent filtering that hid malformed scenes or beats in `parseAndValidateStoryboard`.
  - When a scene is missing `visual_beats`, has an empty `visual_beats` array, or contains malformed beat items (missing/empty `id` or `visual_description`), explicit validation errors are collected identifying the exact scene index and beat index.
  - Storyboard output includes `isValid: boolean` and `validationErrors: string[]`.
  - Zero synthetic replacement beats are created.
  - `StoryboardOutputView` displays a prominent validation error banner with exact error descriptions when `isValid === false`.
  - Video detail page (`src/app/videos/[id]/page.tsx`) detects `isStoryboardInvalid` and disables "Approve & Next →" and "Run All Steps" buttons with explanatory tooltips, preventing invalid storyboard approval and downstream execution while preserving the regeneration workflow.

### 4. Token Telemetry
- **Distinguishing Cumulative vs Last-Attempt Output Tokens**:
  - Added `last_attempt_output_tokens?: number` to `StoryboardMeta` in `src/lib/types.ts`.
  - Updated `StoryboardOutputView.tsx` Details & Metadata grid to clearly distinguish:
    - Cumulative Tokens (In / Out) across all attempts
    - Last Attempt Output Tokens (winning attempt output tokens)
    - Attempts count
    - Reasoning tokens and latency

---

## Phase 2E: Canonical Motion Frontend Synchronization

### 1. Canonical Beat-Level Motion Types (`src/lib/types.ts`)
- **Strict Canonical TypeScript Unions**:
  - `MotionMovement`: `"push_in" | "pull_out" | "pan_left" | "pan_right" | "pan_up" | "pan_down" | "drift" | "static"` (required, no unrestricted strings).
  - `MotionIntensity`: `"subtle" | "moderate" | "dramatic"` (required, no unrestricted strings).
  - `BeatMotionPlan`:
    ```typescript
    export interface BeatMotionPlan {
      movement: MotionMovement;
      intensity: MotionIntensity;
      focal_x?: number | null;
      focal_y?: number | null;
    }
    ```
  - Movement and intensity are strictly required; focal coordinates are optional normalized floats in `[0.0, 1.0]` or explicit `null` indicating automatic safe framing.
  - Zero silent defaulting to `push_in` or `subtle`.
  - Type guards and human-readable label dictionaries: `isValidMotionMovement`, `isValidMotionIntensity`, `getMotionMovementLabel`, `getMotionIntensityLabel`.

### 2. Legacy Architecture Cleanup
- **Verified Obsolete Animation Removal**:
  - Removed deprecated `scene.animation` from `StoryboardScene` interface and parsing.
  - Removed deprecated `beat.camera` from `VisualBeat` and `StoryboardBeat` interfaces.
  - Removed `camera` from `KNOWN_BEAT_KEYS` in `src/lib/storyboard.ts` and registered canonical `motion`.
  - Removed legacy scene-level animation assumptions and fabricated telemetry defaults (e.g. `zoom-in` fallback).
  - Preserved exact beat image retrieval (`/api/videos/{id}/images/beats/{beat_id}`), explicit image reuse (`source_image_id`), and authoritative script narration.

### 3. Storyboard Motion Validation & Obsolete Data Handling
- **Strict Beat Motion Enforcement (`parseAndValidateStoryboard`)**:
  - Visual beats missing canonical `motion` plans trigger actionable validation errors (`Missing required canonical motion plan`).
  - Malformed movements, intensities, or out-of-bound focal coordinates are flagged with explicit scene and beat indices.
  - Storyboards with missing or obsolete motion receive `isValid: false`, causing `StoryboardOutputView` to display a prominent validation error banner.
  - Video detail page (`src/app/videos/[id]/page.tsx`) uses `isBlockedByInvalidStoryboard` to disable "Approve & Next →" and "Run All Steps" buttons, preventing invalid execution while preserving regeneration via standard pipeline reruns.
  - Zero synthetic fallback motion plans are fabricated.

### 4. Visual Beat Motion Controls (`src/components/VisualBeatCard.tsx`)
- **Compact & Canonical Motion Editing**:
  - Camera movement dropdown featuring all 8 canonical movements with descriptive labels.
  - Motion intensity dropdown (`Subtle`, `Moderate`, `Dramatic`).
  - Communicates inline when `static` movement is selected that intensity has no visual effect (scale locked to 1.000).
  - Optional normalized focal coordinate inputs (`X: 0.00 – 1.00`, `Y: 0.00 – 1.00`) with quick preset buttons:
    - `Auto Framing`: Clears coordinates so the backend applies deterministic center defaults (`0.50, 0.42`) safely above subtitles.
    - `Center Safe Zone (0.50, 0.42)`: Explicitly anchors coordinates at the cinematic default.
  - Interactive click-to-frame crosshair selector on 9:16 portrait image thumbnails in edit mode, mapping directly to normalized coordinates.

### 5. Planned vs Executed Motion Telemetry
- **Clear Architectural Distinction**:
  - **Planned Motion** (Storyboard Beat): Movement, intensity, and planned focal coordinates (or auto framing).
  - **Executed Motion** (Render Output / Correlated Telemetry): Actual executed movement (`animation_type`), intensity, resolved zoom scale (`start_scale → end_scale`), viewport translation coordinates (`start_coords → end_coords`), duration in seconds, and frame counts.
  - `RenderOutputView` displays frozen visual style `motion_scale` (from `meta.motion_scale`) in the stats header and correlates planned vs executed motion records in telemetry listings.
  - `StoryboardTimeline` beat inspector displays planned motion and executed animation records side-by-side.

### 6. Storyboard PATCH Serialization & Selective Downstream Invalidation
- **Immutable Beat Updates & Non-Motion Field Preservation**:
  - `updateBeatInScene` supports updating `motion: BeatMotionPlan` immutably, preserving sibling beats, exact beat identities, and scene narration.
  - In `VisualBeatCard.tsx`, `handleSave` performs selective field comparison against the original beat, serializing only genuinely modified fields. When editing motion only, non-motion fields are left untouched, ensuring backend `classify_storyboard_changes` classifies the change as `motion_only`.
- **Backend Selective Invalidation Synchronization (Phase 2E.1 / 2E.2)**:
  - For motion-only edits:
    - **Images & Voiceover**: Status (`done`) and asset outputs (image files, prompt hashes, WAV files, speech alignment caches) are completely preserved.
    - **Render & Subtitles**: Invalidated to `stale`; `video.output_path` and `captioned_video_path` are cleared.
    - Completed video download and watch preview buttons are reset to prevent outdated video from being presented as current.
  - **No-Op Edits**: When saved without modifications, backend `classify_storyboard_changes` classifies the payload as `no_op`, leaving all downstream steps and outputs intact.
  - **Upstream Active Job Fencing**: If an upstream job (`script`, `storyboard`, `images`, `voiceover`) is running or queued, backend `PipelineError` ("Cannot modify storyboard motion while upstream generation jobs are active") is displayed prominently via the video detail alert banner.

---

## Phase 2E.2: Final Canonical Motion Frontend Cleanup

### 1. Canonical Type Synchronization & Strict Guarantees (`src/lib/types.ts`)
- Defined canonical validated interfaces:
  - `ValidatedBeatMotionPlan`: Guarantees non-null canonical `movement: MotionMovement` and `intensity: MotionIntensity`, with optional normalized `focal_x`, `focal_y`.
  - `ValidatedVisualBeat`: Extends `VisualBeat` with guaranteed non-null string `id`, sequential `order`, non-empty `narration_text`, `visual_intent`, and `motion: ValidatedBeatMotionPlan`.
  - `ValidatedStoryboardScene`: Guarantees non-empty `visual_beats: ValidatedVisualBeat[]`.
  - `ValidatedStoryboardData` and `ValidatedStoryboard`: Storyboard schemas where every scene and beat is strictly validated.
- Parsing and validation (`parseAndValidateStoryboard` in `src/lib/storyboard.ts`) fails closed with actionable validation errors if any beat lacks valid canonical motion, preventing silent fallback synthesis or degraded execution.

### 2. Complete Removal of Remaining Legacy Interfaces
- **Removed Deprecated Camera Interfaces**:
  - Deleted `CameraDirection` interface entirely from `src/lib/types.ts`.
  - Removed deprecated `camera?: CameraDirection | null` from `StoryboardBeat`.
- **Removed Obsolete Scene-Level Visual Fields**:
  - Removed `image_prompt`, `shot_type`, `camera_angle`, `focal_point`, `visual_technique`, and `final_prompt` from `StoryboardScene` interface in `src/lib/types.ts`.
  - Cleaned up `parseAndValidateStoryboard` to exclude obsolete scene-level visual fields from parsed scene objects.
  - Updated `updateSceneInList` signature to restrict scene updates strictly to legitimate narrative context (`narration`, `visual_intent`), directing visual and shot edits exclusively to `updateBeatInScene`.
  - Replaced legacy fallback in `StoryboardOutputView.tsx` with an explicit missing-beats alert banner when visual beats are absent.
  - Updated `ImagesOutputView.tsx` to read `shot_type` exclusively from `VisualBeat`.
  - Cleaned up obsolete tests in `tests/phase-1c-contract.test.ts`, `tests/storyboard-beats.test.ts`, and `tests/storyboard-timeline.test.ts`.

### 3. Correct 9:16 Focal Coordinate Interaction & Crosshair Round-Trip
- **Canonical Canvas Reference Space**:
  - Focal coordinates $(focal\_x, focal\_y)$ refer directly to the prepared 9:16 portrait canvas ($2160 \times 3840$ intermediate before zoompan) normalized in $[0.0, 1.0]$.
  - In `VisualBeatCard.tsx`, interactive click-to-frame uses a centered 9:16 container with `object-fit: cover`.
  - Coordinate calculation: $focal\_x = x_{click} / w_{container}$, $focal\_y = y_{click} / h_{container}$.
  - Removed artificial $[0.05, 0.95]$ frontend clamping; coordinates span the full canonical $[0.00, 1.00]$ range and round consistently to 2 decimals.
  - Crosshair position matches stored canonical coordinates across $[0\%, 100\%]$ directly.
  - "Auto Framing" explicitly clears focal coordinates (`""` / `null`) rather than inserting hardcoded defaults, letting the backend apply deterministic safe defaults $(0.50, 0.42)$.
  - Clear user guidance: "Focal coordinates are planned framing anchors; actual camera viewport positions remain subject to backend crop safety."

---

## Phase 3F: Frontend Audio Management and Regeneration

### 1. Canonical TypeScript Contracts & Validation (`src/lib/types.ts`, `src/lib/audio.ts`, `src/lib/storyboard.ts`)
- **Canonical Audio Types (`src/lib/types.ts`)**:
  - Added strongly typed contracts matching backend `app/audio/planning.py`, `app/audio/types.py`, `app/audio/mixer.py`, `app/audio/remux.py`, `app/audio/inspector.py`, and `app/schemas.py`:
    - `AudioDirection` & `MusicCueDirection`
    - `AudioIntention`, `AudioTimingAnchor`, `AudioPlaybackIntent` (`AudioAssetType`, `AudioEnergy`, `AudioProminence`, `TimingAnchorKind`, `PlaybackBehavior`, `DurationMode`)
    - `ResolvedAudioPlan`, `ResolvedAudioItem`, `ResolvedPlaybackPlan`, `SourceRegionSelection` (`ResolutionStatus`, `LoopStrategy`, `SourceRegionKind`, `RegionVerificationStatus`)
    - `AudioMixTelemetry`, `AudioStreamMeasurements`, `ClipGainDecision`, `DuckingParameters`, `BusTelemetry`, `ProcessingOmission`
    - `AudioRemuxTelemetry`, `VisualProvenance`, `AudioRegenerationMode`, `AudioRegenerateRequest`, `PendingAudioRegeneration`, `JobOut`
- **Strict Parsing & Validation (`src/lib/audio.ts`, `src/lib/storyboard.ts`)**:
  - `parseAndValidateStoryboardAudio` validates `audio_intentions` and `resolved_audio_plan` fail-closed without silently converting malformed plans into valid-looking empty plans, while allowing intentionally empty `audio_intentions: []`.
  - `countNarrationPhraseOccurrences` and `normalizeNarrationTextForAudio` match backend word-bounded normalized phrase matching for live `narration_phrase` anchor validation and occurrence disambiguation.
- **Legacy Cleanup**:
  - Removed obsolete `FoleySound`, `FoleyCue`, `foley_palette`, `music_bed_track`, `ambient_bed_track`, `music_duck_db`, and `foley_cues` from `src/lib/types.ts`, `src/lib/storyboard.ts`, and `tests/phase-1c-contract.test.ts`.

### 2. Video Bible Audio Direction (`src/components/VideoBibleOutputView.tsx`)
- Exposes canonical `audio_direction` (`use_background_music`, `music_cues`, `ambience_approach`, `sound_design_preferences`, `context_constraints`) with inline editing.
- Keeps TTS voice fields (`voice_identifier`, `default_speech_speed`) read-only and preserved verbatim so creative edits trigger `audio_direction_only` invalidation on the backend (preserving images and narration).
- Clearly explains that audio direction is creative guidance, not the final soundtrack, and surfaces `audio_direction_stale` notices without triggering silent storyboard regeneration.

### 3. Storyboard Audio Management, Editing & Regeneration (`src/components/StoryboardAudioSection.tsx`, `src/components/AudioIntentionEditorModal.tsx`, `src/components/AudioRegenerationControls.tsx`)
- Organizes intentions by **Music**, **Ambience**, and **Sound Effects** inside `StoryboardOutputView`, distinguishing:
  1. Requested creative intention (`AudioIntention`)
  2. Backend resolved asset (`ResolvedAudioItem`, status, rationale, substitution vs factual match, suitability/loop verification, unresolved reasons)
  3. Executed render mix outcome (`AudioMixTelemetry.clip_gains` and `omissions`)
- Supports adding, editing, and removing intentions via contextual Scene, Beat, and Narration Phrase selectors (with live occurrence validation and immutable `intention_id` preservation), without exposing narration editing, FFmpeg expressions, filesystem paths, or raw gain dB controls.
- Prevents stale or invalid audio plans (`meta.audio_direction_stale`, malformed beats/intentions) from being approved or submitted for audio-only remixing/re-selection.
- Integrates `POST /videos/{video_id}/audio/regenerate` via `api.videos.regenerateAudio` across all three canonical modes (`remix` -> **Remix Audio**, `re_resolve` -> **Re-select Audio Assets**, `update_intentions` -> **Save & Regenerate Audio**), with duplicate-submission locking (`inFlightRef`), HTTP 409 conflict reporting with explicit standard-render fallback option, and `GET /videos/{video_id}/jobs` polling (`["video-jobs", videoId]`).

### 4. Render Audio Summary & Generation-Aware Media Integrity (`src/components/RenderAudioSummary.tsx`, `src/components/VideoPlayer.tsx`, `src/components/SubtitlesOutputView.tsx`)
- Replaces legacy music metadata with `RenderAudioSummary`, displaying soundtrack status (`mixed`, `narration_only`, `intentionally_silent`, `fallback_narration_only`), planned/processed/mixed/omitted counts, per-bus summaries, final encoded loudness/true-peak measurements (with technical-target caveat), `render_execution_mode`, `audio_remux` captioned reuse telemetry, omissions, and collapsible technical diagnostics.
- Updates `VideoPlayer.tsx` (`computeUncaptionedVideoVersion` and `computeCaptionedVideoVersion`) to key blob caches on authoritative artifact paths, `execution_id`, `encoded_audio_stream_hash`, and step finish/revision metadata rather than relying solely on `audio_plan_identity_hash`.
- Refreshes both previews and subtitle queries when active `render` jobs finish, preserves Clean (No Subs) download when uncaptioned render is valid, and hides/marks stale captioned output when `captioned_burned === false` or `subtitles.status === "stale"`.

### 5. Phase 3F.2 Completion (Formerly Deferred Backend-Dependent Capabilities)
- Implemented in Phase 3F.2 following Phase 3F.1 backend approval:
  - **Audio Library Browser (`/audio-library` + Storyboard modal)**: Uses `GET /audio-library/assets` and `GET /audio-library/assets/{asset_id}` (`src/app/audio-library/page.tsx`, `src/components/AudioLibraryBrowser.tsx`).
  - **Authenticated Audio Preview**: Uses `GET /audio-library/assets/{asset_id}/preview` via `Authorization: Bearer` header (`src/lib/audio-preview.ts`, `src/components/AudioPreviewPlayer.tsx`).
  - **Executed Audio Timeline**: Uses `render.audio_mix.executed_timeline` (`src/lib/audio-timeline.ts`, `src/components/ExecutedAudioTimelineView.tsx`).
  - **Dedicated AI Audio Plan Regeneration**: Uses `POST /videos/{video_id}/audio/plan/regenerate` (`src/components/AudioPlanRegenerateControls.tsx`).

---

## Phase 3F.2: Final Frontend Audio Integration

### 1. Audio Library Interface & Authenticated Preview
- **Reusable Library Browser (`src/components/AudioLibraryBrowser.tsx`)**:
  - Dedicated authenticated route `src/app/audio-library/page.tsx` linked in `Navbar.tsx` plus read-only modal entry point inside `StoryboardAudioSection.tsx`.
  - Supports search (`q`), category filter (`music` / `ambience` / `sfx`), `eligible_only`, `mood`, `environment`, `tag`, `loop_suitable`, and offset pagination against `GET /audio-library/assets`, plus detailed inspector modal (`GET /audio-library/assets/{asset_id}`) showing usable regions, loudness, license/attribution provenance, quality notes, and explicit exclusion reasons. Strictly read-only (no uploads, deletions, external downloads, or manual asset overrides).
- **Single-Active Authenticated Preview (`src/lib/audio-preview.ts`, `src/components/AudioPreviewPlayer.tsx`)**:
  - Fetches preview blobs on demand via `api.audioLibrary.getPreviewBlob` with `Authorization: Bearer <token>` (never placing tokens in URL query parameters).
  - Enforces a single active recording preview across library cards and resolved storyboard intentions, cancels superseded in-flight requests via `AbortController`, and revokes blob Object URLs through `ObjectUrlRegistry`. Clearly distinguishes previewing the **original source recording** from executed soundtrack playback.

### 2. Resolved Asset Hydration & AI Audio Plan Regeneration
- **Storyboard Resolved Metadata (`src/components/StoryboardAudioSection.tsx`)**:
  - Consumes `resolved_audio_plan.items[*].selected_asset_summary` (display name, description, duration, license, source provider, creator, attribution, commercial/production eligibility) and batch-hydrates extended library metadata (moods, verified usable regions, quality notes, disk availability) via a single `GET /audio-library/assets?ids=...` call (`collectUniqueResolvedAssetIds`).
- **Dedicated AI Audio Plan Regeneration (`src/components/AudioPlanRegenerateControls.tsx`, `src/components/StepDetailPanel.tsx`)**:
  - Integrates `POST /videos/{video_id}/audio/plan/regenerate` (`AudioPlanRegenerateRequest`: optional `prompt`, `force_refresh`, `change_summary`) returning HTTP 202 and polling `["video", videoId]` / `["video-jobs", videoId]`.
  - Resolves `meta.audio_direction_stale` without touching scenes, images, motion, or voiceover (invalidating only `render` and `subtitles`), persists active-job state via `_pending_audio_plan_regeneration` across browser refreshes, distinguishes `meta.audio_plan_only` runs from full storyboard reruns, and respects approval-enabled (`awaiting_approval`) vs approval-disabled (`done`) channel settings.

### 3. Executed Audio Timeline, Telemetry & Stale Media Protection
- **Executed Audio Timeline (`src/lib/audio-timeline.ts`, `src/components/ExecutedAudioTimelineView.tsx`)**:
  - Renders 4 logical tracks (**Narration**, **Music**, **Ambience**, **Sound Effects**) using `render.audio_mix.executed_timeline` timestamps and `output_video_duration_seconds`.
  - Stacks overlapping placements across lanes cleanly, represents repeated SFX occurrences independently (`occurrence_index`), displays Narration strictly as an aggregate duration span (without fabricated speech segments or waveforms), lists omitted cues separately without timeline coordinates, handles intentionally empty vs narration-only fallback states, provides a placement inspector (`source_start_seconds`–`source_end_seconds`, loop cycles/verification, optional technical gain), and withholds stale mix data.
- **Render Telemetry & Stale Media Protection (`src/components/RenderAudioSummary.tsx`, `src/components/VideoPlayer.tsx`, `src/app/videos/[id]/page.tsx`)**:
  - Updates `RenderAudioSummary` to surface `resolved_count` alongside intention vs placement counts (avoiding invalid % ratios across different units) and warns explicitly via `isAacPeakOvershoot` when `audio_remux.aac_peak_within_ceiling === false` (reporting `aac_remaining_overshoot_db`).
  - Extends `VideoPlayer` and `VideoDetailPage` outdated/download guards to treat `storyboard.output.meta.audio_direction_stale === true` as stale for both uncaptioned and captioned previews/downloads (matching backend HTTP 409 behavior).

---

## Phase 3G.1D: Audio Planning and Execution Diagnostics — Frontend Integration

### 1. Canonical Contracts & Honest Semantics (`src/lib/types.ts`, `src/lib/audio.ts`, `src/lib/audio-timeline.ts`)
- **Planning & Outcome Types**: Added exact backend unions `AudioMusicDecision`, `AudioSoundDesignDecision`, `AudioPlanOutcome`, and `AudioOutcomeCode` matching `app/audio/ai_planner.py` and `app/audio/mixer.py`, extended `ResolvedAudioPlan` with `intentional_silence?: boolean`, extended `StoryboardMeta` with `audio_plan_outcome`, `audio_plan_music_decision`, `audio_plan_sound_design_decision`, `audio_plan_fallback_reason`, `visual_storyboard_*`, `audio_plan_*`, and identity hashes, and extended `ExecutedAudioTimeline` and `AudioMixTelemetry` with `outcome_code` and `outcome_summary`.
- **Outcome & Decision Helpers (`src/lib/audio.ts`, `src/lib/audio-timeline.ts`)**:
  - Added `resolveStoryboardAudioPlanDiagnostics`, `getMusicDecisionDisplay`, `getSoundDesignDecisionDisplay`, and `getAudioOutcomeDisplay` supporting all 7 `AudioOutcomeCode` outcomes without conflating missing audio plans or unresolved audio with intentional silence, or optional cue omissions with FFmpeg crashes.

### 2. Storyboard Audio Planning & Stage Telemetry (`src/components/StoryboardAudioSection.tsx`, `src/components/StoryboardOutputView.tsx`)
- Surfaces dedicated canonical planning outcome banners distinguishing planned soundtracks, partial resolution, unresolved requested recordings, music-only creative decisions, intentional narration-only silence, missing audio plans, and degraded planning fallback (displaying `audio_plan_fallback_reason` verbatim alongside **Regenerate AI Audio Plan**).
- Renders explicit human-readable music (`Use Video Bible Music`, `Custom Music`, `Omit Music`) and sound-design decision badges without altering client PATCH/regenerate payloads (never sending server-owned `resolved_audio_plan` or `meta`).
- Displays per-stage Visual Storyboard (`visual_storyboard_*`) and Dedicated AI Audio Planning (`audio_plan_*`) telemetry inside `StoryboardOutputView` Details & Metadata while preserving the 8-step UI (zero invented live progress percentages or extra steps).

### 3. Render Outcome Diagnostics & Honest Silence Representation (`src/components/RenderAudioSummary.tsx`, `src/components/ExecutedAudioTimelineView.tsx`, `src/components/AudioIntentionEditorModal.tsx`)
- Integrates all 7 `AudioOutcomeCode` states (`mixed_soundtrack`, `partial_audio_resolution`, `intentional_narration_only`, `no_audio_plan`, `unresolved_requested_audio`, `timeline_or_processing_omitted`, `mixing_failure_fallback`) using backend `outcome_summary` and alerting clearly when a rendered video omits requested soundtrack layers.
- Separates intentional silence cues (`omission_reason_code === "intentionally_silent"` / `behavior === "silence"`) from mixed timeline intervals and non-silence omissions, explicitly stating that silence cues do not mute overlapping continuous music or ambience beds and never fabricating mute intervals or volume automation.

---

## Testing & Quality Assurance

- **Test Suite**: 294 tests passing across 21 test suites (`npm test`).
  - Phase 3G.1D canonical planning outcomes, all 7 render `outcome_code` states, honest silence semantics, music omission labels, and editing/stale guardrails in `tests/phase-3g1d-audio-diagnostics.test.ts` (8 tests).
  - Phase 3F.2 audio library, preview controller, AI audio plan regeneration, executed timeline, AAC overshoot, and UI guardrails in `tests/phase-3f2-audio-integration.test.ts` (9 tests).
  - Phase 3F audio contracts, validation, regeneration API, cache invalidation, and legacy cleanup tests in `tests/phase-3f-audio-contract.test.ts` (11 tests).
  - Phase 2E & 2E.2 canonical motion contract tests in `tests/phase-2e-motion-contract.test.ts`.
- **TypeScript**: Strict type check with `npx tsc --noEmit` (0 errors).
- **ESLint**: Complete lint check with `npm run lint` (0 errors, 0 warnings).
- **Build**: Verified with `npx next build --webpack` (0 errors across all app routes including `/audio-library`; default `npm run build` with Next 16 Turbopack still hits an upstream `@tailwindcss/turbopack` panic unrelated to application code).
