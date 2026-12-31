import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  AUDIO_MUSIC_DECISIONS,
  AUDIO_OUTCOME_CODES,
  AUDIO_PLAN_OUTCOMES,
  AUDIO_SOUND_DESIGN_DECISIONS,
  createDefaultAudioIntention,
  getAudioOutcomeDisplay,
  getMusicDecisionDisplay,
  getSoundDesignDecisionDisplay,
  isValidAudioMusicDecision,
  isValidAudioOutcomeCode,
  isValidAudioPlanOutcome,
  isValidAudioSoundDesignDecision,
  parseAndValidateStoryboardAudio,
  resolveStoryboardAudioPlanDiagnostics,
} from "../src/lib/audio.ts";
import { buildExecutedTimelineModel } from "../src/lib/audio-timeline.ts";
import { PIPELINE_STEP_NAMES } from "../src/lib/types.ts";
import type {
  AudioIntention,
  AudioMixTelemetry,
  AudioOutcomeCode,
  ExecutedAudioTimeline,
  ResolvedAudioPlan,
  StoryboardScene,
} from "../src/lib/types.ts";

const SAMPLE_SCENES: StoryboardScene[] = [
  {
    index: 1,
    narration: "Dark clouds gathered over the harbor.",
    est_seconds: 4.0,
    visual_intent: "establishing",
    visual_beats: [
      {
        id: "beat_1_1",
        order: 1,
        narration_text: "Dark clouds gathered over the harbor.",
        visual_intent: "establishing",
        visual_description: "Harbor skyline under dark clouds",
        motion: { movement: "push_in", intensity: "subtle" },
      },
    ],
  },
];

function makeIntention(id: string, type: AudioIntention["asset_type"]): AudioIntention {
  return {
    ...createDefaultAudioIntention(type, [], 1),
    intention_id: id,
    description: "Test sound cue",
    narrative_purpose: "Support scene atmosphere",
  };
}

function makeResolvedPlan(
  items: ResolvedAudioPlan["items"],
  intentionalSilence: boolean = false
): ResolvedAudioPlan {
  return {
    schema_version: 1,
    resolution_mode: "local_only",
    auto_discovery_enabled: false,
    intentional_silence: intentionalSilence,
    resolved_at: "2026-12-03T12:00:00Z",
    context_constraints: [],
    items,
    warnings: [],
  };
}

// ============================================================================
// 1. Canonical Planning Outcome Parsing & Enums
// ============================================================================

test("Phase 3G.1D — canonical audio planning decision & outcome enums match backend verbatim", () => {
  assert.deepEqual(AUDIO_MUSIC_DECISIONS, [
    "use_video_bible_music",
    "custom_music",
    "omit_music",
  ]);
  assert.deepEqual(AUDIO_SOUND_DESIGN_DECISIONS, [
    "planned_cues",
    "music_only",
    "intentional_silence",
  ]);
  assert.deepEqual(AUDIO_PLAN_OUTCOMES, [
    "planned",
    "intentional_silence",
    "music_only",
    "degraded_fallback",
  ]);
  assert.deepEqual(AUDIO_OUTCOME_CODES, [
    "mixed_soundtrack",
    "partial_audio_resolution",
    "intentional_narration_only",
    "no_audio_plan",
    "unresolved_requested_audio",
    "timeline_or_processing_omitted",
    "mixing_failure_fallback",
  ]);

  assert.equal(isValidAudioMusicDecision("omit_music"), true);
  assert.equal(isValidAudioMusicDecision("bad_val"), false);
  assert.equal(isValidAudioSoundDesignDecision("music_only"), true);
  assert.equal(isValidAudioPlanOutcome("degraded_fallback"), true);
  assert.equal(isValidAudioOutcomeCode("timeline_or_processing_omitted"), true);
});

test("Phase 3G.1D — parseAndValidateStoryboardAudio preserves intentional_silence boolean strictly", () => {
  const silentParsed = parseAndValidateStoryboardAudio(
    {
      audio_intentions: [],
      resolved_audio_plan: makeResolvedPlan([], true),
    },
    SAMPLE_SCENES,
    "Dark clouds gathered over the harbor."
  );
  assert.equal(silentParsed.isValid, true);
  assert.equal(silentParsed.resolvedAudioPlan?.intentional_silence, true);

  const nonSilentEmpty = parseAndValidateStoryboardAudio(
    {
      audio_intentions: [],
      resolved_audio_plan: makeResolvedPlan([], false),
    },
    SAMPLE_SCENES,
    "Dark clouds gathered over the harbor."
  );
  assert.equal(nonSilentEmpty.isValid, true);
  assert.equal(nonSilentEmpty.resolvedAudioPlan?.intentional_silence, false);
});

// ============================================================================
// 2. Degraded Planning Warning, Intentional Silence vs Missing Plan, Music Omission
// ============================================================================

test("Phase 3G.1D — degraded planning fallback surfaces exact fallback reason without hiding unresolved items", () => {
  const musIntention = makeIntention("music_opening", "music");
  const plan = makeResolvedPlan([
    {
      intention: musIntention,
      status: "resolved",
      selected_asset_id: "mus_dark_drone_01",
      selection_rationale: "Fallback Characters & World music resolved",
      used_creative_substitution: false,
      quality_warnings: [],
      discovery_attempted: false,
      reused_previous_selection: false,
    },
  ]);

  const diag = resolveStoryboardAudioPlanDiagnostics({
    meta: {
      audio_plan_outcome: "degraded_fallback",
      audio_plan_music_decision: "use_video_bible_music",
      audio_plan_sound_design_decision: "music_only",
      audio_plan_fallback_reason: "LLM timeout after 2 attempts",
    },
    audioIntentions: [musIntention],
    resolvedAudioPlan: plan,
  });

  assert.equal(diag.stateKind, "degraded_fallback");
  assert.equal(diag.hasDegradedFallback, true);
  assert.equal(diag.fallbackReason, "LLM timeout after 2 attempts");
  assert.equal(diag.isIntentionalSilence, false);
  assert.equal(diag.resolvedCount, 1);
  assert.match(diag.headline, /Degraded/i);
});

test("Phase 3G.1D — distinguishes intentional_silence from missing audio plan and unresolved requested cues", () => {
  // 1. Intentional silence (`intentional_silence: true`, items: [])
  const intentionalDiag = resolveStoryboardAudioPlanDiagnostics({
    meta: {
      audio_plan_outcome: "intentional_silence",
      audio_plan_music_decision: "omit_music",
      audio_plan_sound_design_decision: "intentional_silence",
    },
    audioIntentions: [],
    resolvedAudioPlan: makeResolvedPlan([], true),
  });
  assert.equal(intentionalDiag.stateKind, "intentional_narration_only");
  assert.equal(intentionalDiag.isIntentionalSilence, true);
  assert.equal(intentionalDiag.isMissingPlan, false);
  assert.equal(intentionalDiag.isExplicitMusicOmitted, true);

  // 2. Missing plan (`resolved_audio_plan: null`)
  const missingDiag = resolveStoryboardAudioPlanDiagnostics({
    meta: {},
    audioIntentions: [],
    resolvedAudioPlan: null,
  });
  assert.equal(missingDiag.stateKind, "missing_plan");
  assert.equal(missingDiag.isMissingPlan, true);
  assert.equal(missingDiag.isIntentionalSilence, false);

  // 3. Unresolved requested audio (MUST NOT appear as intentional silence!)
  const unresolvedCue = makeIntention("sfx_rare_roar", "sfx");
  const unresolvedDiag = resolveStoryboardAudioPlanDiagnostics({
    meta: {
      audio_plan_outcome: "planned",
      audio_plan_music_decision: "omit_music",
      audio_plan_sound_design_decision: "planned_cues",
    },
    audioIntentions: [unresolvedCue],
    resolvedAudioPlan: makeResolvedPlan([
      {
        intention: unresolvedCue,
        status: "unresolved_no_match",
        unresolved_reason: "No eligible dinosaur roar in local catalog.",
        selection_rationale: "",
        used_creative_substitution: false,
        quality_warnings: [],
        discovery_attempted: false,
        reused_previous_selection: false,
      },
    ]),
  });
  assert.equal(unresolvedDiag.stateKind, "unresolved_requested");
  assert.equal(unresolvedDiag.isIntentionalSilence, false);
  assert.equal(unresolvedDiag.unresolvedCount, 1);
  assert.equal(unresolvedDiag.isExplicitMusicOmitted, true);
});

test("Phase 3G.1D — explicit music and sound design decision labels avoid raw internal enum strings", () => {
  const omit = getMusicDecisionDisplay("omit_music")!;
  const useVb = getMusicDecisionDisplay("use_video_bible_music")!;
  const custom = getMusicDecisionDisplay("custom_music")!;
  assert.equal(omit.label, "Omit Music");
  assert.equal(useVb.label, "Use Characters & World Music");
  assert.equal(custom.label, "Custom Music");

  const planned = getSoundDesignDecisionDisplay("planned_cues")!;
  const musicOnly = getSoundDesignDecisionDisplay("music_only")!;
  const silence = getSoundDesignDecisionDisplay("intentional_silence")!;
  assert.equal(planned.label, "Planned Sound Cues");
  assert.equal(musicOnly.label, "Music-Only Soundtrack");
  assert.equal(silence.label, "Intentional Narration-Only Silence");
  assert.doesNotMatch(useVb.label, /_/);
  assert.doesNotMatch(silence.label, /_/);
});

// ============================================================================
// 3. All Seven Render Audio Outcome Codes & Honest Silence Timeline Semantics
// ============================================================================

test("Phase 3G.1D — getAudioOutcomeDisplay handles all 7 backend outcome_code values accurately", () => {
  const cases: Array<{
    code: AudioOutcomeCode;
    status: AudioMixTelemetry["status"];
    missingSoundtrack: boolean;
    isFailure: boolean;
    isSilence: boolean;
    customSummary: string;
  }> = [
    {
      code: "mixed_soundtrack",
      status: "mixed",
      missingSoundtrack: false,
      isFailure: false,
      isSilence: false,
      customSummary: "Mixed 3 audio placement(s) across 3/3 planned non-silent intentions.",
    },
    {
      code: "partial_audio_resolution",
      status: "mixed",
      missingSoundtrack: true,
      isFailure: false,
      isSilence: false,
      customSummary: "Mixed 1 audio placement(s) (1/2 non-silent intentions resolved; 1 omitted/unresolved).",
    },
    {
      code: "intentional_narration_only",
      status: "intentionally_silent",
      missingSoundtrack: false,
      isFailure: false,
      isSilence: true,
      customSummary: "Intentional narration-only soundtrack (all planned audio intentions specify silence).",
    },
    {
      code: "no_audio_plan",
      status: "narration_only",
      missingSoundtrack: false,
      isFailure: false,
      isSilence: false,
      customSummary: "No audio intentions or resolved audio plan were provided; rendered narration-only.",
    },
    {
      code: "unresolved_requested_audio",
      status: "narration_only",
      missingSoundtrack: true,
      isFailure: false,
      isSilence: false,
      customSummary: "2 audio intention(s) were planned, but 0 resolved to eligible local recordings; rendered narration-only.",
    },
    {
      code: "timeline_or_processing_omitted",
      status: "narration_only",
      missingSoundtrack: true,
      isFailure: false,
      isSilence: false,
      customSummary: "2/2 audio intention(s) resolved, but all were omitted during timeline resolution or audio processing; rendered narration-only.",
    },
    {
      code: "mixing_failure_fallback",
      status: "fallback_narration_only",
      missingSoundtrack: true,
      isFailure: true,
      isSilence: false,
      customSummary: "Optional soundtrack mixing failed and fell back to narration-only: timeout.",
    },
  ];

  for (const c of cases) {
    const out = getAudioOutcomeDisplay({
      audioMix: {
        status: c.status,
        outcome_code: c.code,
        outcome_summary: c.customSummary,
        planned_count: c.code === "no_audio_plan" ? 0 : 2,
        resolved_count: c.code === "mixed_soundtrack" ? 2 : c.code === "partial_audio_resolution" ? 1 : 0,
        processed_count: 0,
        mixed_count: c.status === "mixed" ? 1 : 0,
        omitted_count: 0,
        fallback_used: c.isFailure,
      },
    });
    assert.ok(out, `Expected outcome display for ${c.code}`);
    assert.equal(out.code, c.code);
    assert.equal(out.missingRequestedSoundtrack, c.missingSoundtrack);
    assert.equal(out.isMixingFailure, c.isFailure);
    assert.equal(out.isIntentionalSilence, c.isSilence);
    assert.equal(out.summary, c.customSummary);
  }
});

test("Phase 3G.1D — ExecutedTimeline separates silence cues without mute intervals and separates no_audio_plan vs intentional silence", () => {
  // 1. no_audio_plan must NOT report isIntentionallyEmpty = true
  const noPlanTl: ExecutedAudioTimeline = {
    schema_version: 1,
    status: "narration_only",
    outcome_code: "no_audio_plan",
    outcome_summary: "No audio intentions or resolved audio plan were provided; rendered narration-only.",
    narration_duration_seconds: 12,
    output_video_duration_seconds: 12,
    planned_count: 0,
    resolved_count: 0,
    processed_count: 0,
    mixed_count: 0,
    omitted_count: 0,
    fallback_used: false,
    placements: [],
  };
  const noPlanModel = buildExecutedTimelineModel(noPlanTl);
  assert.equal(noPlanModel.isIntentionallyEmpty, false);
  assert.equal(noPlanModel.isMissingAudioPlan, true);

  // 2. Overlapping music + silence cue: silence goes into silencePlacements, NOT mixedPlacements or mute intervals, NOT failed omissions
  const mixedWithSilenceTl: ExecutedAudioTimeline = {
    schema_version: 1,
    status: "mixed",
    outcome_code: "mixed_soundtrack",
    narration_duration_seconds: 15,
    output_video_duration_seconds: 15,
    planned_count: 2,
    resolved_count: 1,
    processed_count: 1,
    mixed_count: 1,
    omitted_count: 1,
    fallback_used: false,
    placements: [
      {
        placement_id: "pl_music_bg",
        intention_id: "music_bg",
        asset_id: "mus_pad_01",
        category: "music",
        status: "mixed",
        timeline_start_seconds: 0,
        timeline_end_seconds: 15,
        source_start_seconds: 0,
        source_end_seconds: 15,
        playback_behavior: "continuous",
        loop_applied: false,
        loop_cycles: 1,
        loop_verified: false,
      },
      {
        placement_id: "pause_silence_s2",
        intention_id: "pause_silence_s2",
        category: "sfx",
        status: "omitted",
        omission_reason_code: "intentionally_silent",
        omission_reason: "Intentional creative silence preserved; no audio asset attached.",
        playback_behavior: "silence",
        loop_applied: false,
        loop_cycles: 1,
        loop_verified: false,
      },
    ],
  };

  const silModel = buildExecutedTimelineModel(mixedWithSilenceTl);
  assert.equal(silModel.mixedPlacements.length, 1);
  assert.equal(silModel.omittedPlacements.length, 0);
  assert.equal(silModel.silencePlacements.length, 1);
  assert.equal(silModel.silencePlacements[0].intention_id, "pause_silence_s2");
});

// ============================================================================
// 4. Editing Contracts, Pipeline UI & Protection Guardrails
// ============================================================================

test("Phase 3G.1D — Editing/regeneration payloads never send server-owned resolved_audio_plan or meta; seven-stage UI preserved", () => {
  const root = process.cwd();
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

  const stepPanel = read("src/components/StepDetailPanel.tsx");
  // Client PATCH sends scenes and/or audio_intentions only — never resolved_audio_plan or meta
  assert.match(stepPanel, /\{\s*storyboard:\s*\{\s*scenes:\s*updatedScenes\s*\}\s*\}/);
  assert.match(stepPanel, /audio_intentions:\s*updatedIntentions/);
  assert.doesNotMatch(stepPanel, /onUpdateContent\?\.\([^)]*resolved_audio_plan/);
  assert.match(stepPanel, /_pending_audio_plan_regeneration/);
  assert.match(stepPanel, /_pending_audio_regeneration/);

  const regenControls = read("src/components/AudioRegenerationControls.tsx");
  assert.doesNotMatch(regenControls, /resolved_audio_plan/);
  assert.doesNotMatch(regenControls, /audio_plan_outcome/);

  const sbAudio = read("src/components/StoryboardAudioSection.tsx");
  assert.match(sbAudio, /resolveStoryboardAudioPlanDiagnostics/);
  assert.match(sbAudio, /storyboard-audio-plan-diagnostics/);
  assert.match(sbAudio, /audio-plan-degraded-fallback-notice/);
  assert.match(sbAudio, /do not mute overlapping continuous/i);

  const renderSummary = read("src/components/RenderAudioSummary.tsx");
  assert.match(renderSummary, /getAudioOutcomeDisplay/);
  assert.match(renderSummary, /audio-outcome-banner/);
  assert.match(renderSummary, /render-audio-silence-cues/);

  const timelineView = read("src/components/ExecutedAudioTimelineView.tsx");
  assert.match(timelineView, /timeline-silence-cues/);
  assert.match(timelineView, /timeline-missing-plan-notice/);
  assert.match(timelineView, /timeline-unresolved-empty-notice/);

  // Seven canonical stages, with old creative rows handled as read-only legacy steps.
  assert.equal(PIPELINE_STEP_NAMES.length, 7);
  assert.equal((PIPELINE_STEP_NAMES as readonly string[]).includes("creative"), true);
  assert.equal((PIPELINE_STEP_NAMES as readonly string[]).includes("script"), false);
  assert.equal((PIPELINE_STEP_NAMES as readonly string[]).includes("creative_direction"), false);
  assert.equal((PIPELINE_STEP_NAMES as readonly string[]).includes("audio_planning"), false);

  const videoPlayer = read("src/components/VideoPlayer.tsx");
  assert.match(videoPlayer, /isStoryboardAudioDirStale/);
});
