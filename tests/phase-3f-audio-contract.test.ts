import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  AUDIO_ASSET_TYPES,
  AUDIO_ENERGIES,
  AUDIO_PROMINENCES,
  AUDIO_REGENERATION_MODES,
  AUDIO_REGENERATION_MODE_INFO,
  DURATION_MODES,
  PLAYBACK_BEHAVIORS,
  RESOLUTION_STATUSES,
  TIMING_ANCHOR_KINDS,
  computeCaptionedVideoVersion,
  computeUncaptionedVideoVersion,
  correlateIntentionWithRenderMix,
  countNarrationPhraseOccurrences,
  createDefaultAudioIntention,
  deriveAssetDisplayName,
  formatTimingAnchor,
  getMixStatusDisplay,
  getResolutionStatusDisplay,
  groupAudioIntentionsByCategory,
  normalizeNarrationTextForAudio,
  parseAndValidateStoryboardAudio,
  parseAudioDirection,
  validateAudioIntention,
  validateAudioIntentionsList,
} from "../src/lib/audio.ts";
import {
  evaluateRenderStaleness,
  parseAndValidateStoryboard,
  updateBeatInScene,
} from "../src/lib/storyboard.ts";
import { ApiError, api } from "../src/lib/api.ts";
import type {
  AudioDirection,
  AudioIntention,
  AudioMixTelemetry,
  AudioRemuxTelemetry,
  ResolvedAudioPlan,
  StepOut,
  StoryboardScene,
} from "../src/lib/types.ts";

const SAMPLE_SCENES: StoryboardScene[] = [
  {
    index: 1,
    narration: "A massive iron tank groaned in the winter sun before the iron tank burst.",
    est_seconds: 5.0,
    visual_intent: "establishing",
    visual_beats: [
      {
        id: "beat_1_1",
        order: 1,
        narration_text: "A massive iron tank groaned in the winter sun",
        visual_intent: "establishing",
        visual_description: "Towering riveted tank in Boston harbor",
        motion: { movement: "push_in", intensity: "subtle", focal_x: 0.5, focal_y: 0.4 },
      },
      {
        id: "beat_1_2",
        order: 2,
        narration_text: "before the iron tank burst.",
        visual_intent: "action_event",
        visual_description: "Rivets shearing under pressure",
        motion: { movement: "static", intensity: "moderate" },
      },
    ],
  },
  {
    index: 2,
    narration: "Dark molasses surged through cobblestone streets.",
    est_seconds: 4.0,
    visual_intent: "action_event",
    visual_beats: [
      {
        id: "beat_2_1",
        order: 1,
        narration_text: "Dark molasses surged through cobblestone streets.",
        visual_intent: "action_event",
        visual_description: "Wave of dark syrup rushing down the street",
        motion: { movement: "pan_right", intensity: "dramatic" },
      },
    ],
  },
];

function makeBaseStoryboardPayload(
  extraSb: Record<string, unknown> = {},
  meta: Record<string, unknown> = {}
) {
  return {
    storyboard: {
      visual_style: "stylized_2d_narrative",
      style_source: "channel",
      scenes: SAMPLE_SCENES,
      total_seconds: 9.0,
      ...extraSb,
    },
    warnings: [],
    meta: {
      task: "storyboard",
      ...meta,
    },
  };
}

// ============================================================================
// 1. Canonical Enumerations & Legacy Removal
// ============================================================================

test("Phase 3F — Canonical audio constants match backend schemas", () => {
  assert.deepEqual(AUDIO_ASSET_TYPES, ["music", "ambience", "sfx"]);
  assert.deepEqual(AUDIO_ENERGIES, ["low", "medium", "high"]);
  assert.deepEqual(AUDIO_PROMINENCES, ["background", "subtle", "moderate", "featured"]);
  assert.deepEqual(TIMING_ANCHOR_KINDS, [
    "entire_video",
    "narrative_section",
    "scene_start",
    "scene_duration",
    "beat_start",
    "beat_duration",
    "narration_phrase",
  ]);
  assert.deepEqual(PLAYBACK_BEHAVIORS, [
    "one_shot",
    "partial_excerpt",
    "continuous",
    "loop_or_extend",
    "repeated_events",
    "silence",
  ]);
  assert.deepEqual(DURATION_MODES, ["natural", "match_anchor", "bounded_seconds"]);
  assert.deepEqual(RESOLUTION_STATUSES, [
    "resolved",
    "unresolved_no_match",
    "unresolved_context_incompatible",
    "unresolved_no_verified_region",
    "unresolved_asset_unavailable",
    "omitted_silence",
  ]);
  assert.deepEqual(AUDIO_REGENERATION_MODES, ["remix", "re_resolve", "update_intentions"]);
});

test("Phase 3F — Legacy music and Foley contracts are completely removed", () => {
  const typesSrc = fs.readFileSync(path.resolve("src/lib/types.ts"), "utf-8");
  const storyboardSrc = fs.readFileSync(path.resolve("src/lib/storyboard.ts"), "utf-8");

  for (const legacySymbol of [
    "FoleySound",
    "FoleyCue",
    "foley_palette",
    "music_bed_track",
    "ambient_bed_track",
    "music_duck_db",
    "foley_cues",
  ]) {
    assert.equal(
      typesSrc.includes(legacySymbol),
      false,
      `Obsolete symbol '${legacySymbol}' must be removed from src/lib/types.ts`
    );
  }

  const knownKeysBlock =
    storyboardSrc.match(/const KNOWN_BEAT_KEYS = new Set\(\[([\s\S]*?)\]\)/)?.[1] ?? "";
  assert.equal(
    knownKeysBlock.includes('"foley_cues"'),
    false,
    "Obsolete 'foley_cues' must be removed from KNOWN_BEAT_KEYS in src/lib/storyboard.ts"
  );

  // parseVisualBeat strips legacy foley_cues if encountered on old payloads
  const validated = parseAndValidateStoryboard(
    makeBaseStoryboardPayload({
      scenes: [
        {
          ...SAMPLE_SCENES[0],
          visual_beats: [
            {
              ...SAMPLE_SCENES[0].visual_beats![0],
              foley_cues: [{ foley_id: "legacy_cue" }],
            },
          ],
        },
      ],
    })
  );
  assert.ok(validated);
  assert.equal("foley_cues" in validated.scenes[0].visual_beats[0], false);
});

// ============================================================================
// 2. Video Bible AudioDirection Parsing & Preservation
// ============================================================================

test("Phase 3F — parseAudioDirection parses canonical Video Bible audio direction", () => {
  const parsed: AudioDirection = parseAudioDirection({
    voice_identifier: "am_fenrir",
    default_speech_speed: 1.05,
    use_background_music: true,
    music_cues: [
      {
        section: "entire_video",
        description: "Restrained low strings and dark pulse",
        moods: ["tense", "historical"],
        energy: "low",
        musical_characteristics: ["no vocals", "slow pulse"],
        prominence: "background",
        allow_creative_substitution: true,
      },
    ],
    ambience_approach: "Sparse Boston winter harbor wind",
    sound_design_preferences: "Authentic 1919 industrial creaks; no modern traffic",
    context_constraints: ["historical_1919", "no_modern_traffic"],
  });

  assert.equal(parsed.voice_identifier, "am_fenrir");
  assert.equal(parsed.default_speech_speed, 1.05);
  assert.equal(parsed.use_background_music, true);
  assert.equal(parsed.music_cues.length, 1);
  assert.equal(parsed.music_cues[0].energy, "low");
  assert.deepEqual(parsed.context_constraints, ["historical_1919", "no_modern_traffic"]);
});

// ============================================================================
// 3. Audio Intention Validation, Phrase Occurrences & Strict Malformed Rejection
// ============================================================================

test("Phase 3F — Narration phrase occurrence matching and validation", () => {
  const narration = SAMPLE_SCENES[0].narration;
  assert.equal(normalizeNarrationTextForAudio("Iron Tank!"), "iron tank");
  assert.equal(countNarrationPhraseOccurrences(narration, "iron tank"), 2);
  assert.equal(countNarrationPhraseOccurrences(narration, "winter sun"), 1);
  assert.equal(countNarrationPhraseOccurrences(narration, "spaceship"), 0);

  const validOcc2: AudioIntention = {
    intention_id: "sfx_tank_burst",
    asset_type: "sfx",
    description: "Sharp metallic rivet shear",
    identity_tags: ["metal", "rivet", "burst"],
    moods: [],
    environments: [],
    events: ["shear"],
    energy: "high",
    narrative_purpose: "Punctuate tank rupture",
    anchor: {
      kind: "narration_phrase",
      scene_index: 1,
      narration_phrase: "iron tank",
      phrase_occurrence: 2,
      offset_seconds: 0.1,
    },
    playback: {
      behavior: "one_shot",
      duration_mode: "natural",
      preserve_transient_decay: true,
      allow_looping: false,
    },
    prominence: "moderate",
    allow_creative_substitution: false,
    context_constraints: [],
  };

  assert.deepEqual(validateAudioIntention(validOcc2, SAMPLE_SCENES, narration), []);

  // Occurrence #3 exceeds actual count (2) -> explicit validation error
  const invalidOcc3: AudioIntention = {
    ...validOcc2,
    anchor: { ...validOcc2.anchor, phrase_occurrence: 3 },
  };
  const occErrors = validateAudioIntention(invalidOcc3, SAMPLE_SCENES, narration);
  assert.ok(occErrors.some((e) => e.includes("exceeds actual occurrences (2)")));

  // Missing phrase -> explicit validation error
  const missingPhrase: AudioIntention = {
    ...validOcc2,
    anchor: { ...validOcc2.anchor, narration_phrase: "modern siren" },
  };
  const missingErrors = validateAudioIntention(missingPhrase, SAMPLE_SCENES, narration);
  assert.ok(missingErrors.some((e) => e.includes("was not found verbatim")));

  // one_shot with allow_looping -> rejected
  const loopingOneShot: AudioIntention = {
    ...validOcc2,
    playback: { ...validOcc2.playback, allow_looping: true },
  };
  assert.ok(
    validateAudioIntention(loopingOneShot, SAMPLE_SCENES, narration).some((e) =>
      e.includes("one_shot playback cannot enable allow_looping")
    )
  );
});

test("Phase 3F — Malformed audio plans are never silently converted to valid empty plans", () => {
  // 1. Non-array audio_intentions
  const badIntentions = parseAndValidateStoryboard(
    makeBaseStoryboardPayload({ audio_intentions: "not-an-array" })
  );
  assert.ok(badIntentions);
  assert.equal(badIntentions.isValid, false);
  assert.ok(
    badIntentions.validationErrors?.some((e) =>
      e.includes("Malformed storyboard audio_intentions")
    )
  );
  assert.equal(badIntentions.audio_intentions, undefined);

  // 2. Malformed resolved_audio_plan
  const badResolved = parseAndValidateStoryboard(
    makeBaseStoryboardPayload({
      audio_intentions: [],
      resolved_audio_plan: { schema_version: 1, items: [{ status: "bogus_status" }] },
    })
  );
  assert.ok(badResolved);
  assert.equal(badResolved.isValid, false);
  assert.ok(
    badResolved.validationErrors?.some((e) => e.includes("invalid status 'bogus_status'"))
  );
  assert.equal(badResolved.resolved_audio_plan, undefined);

  // 3. Intentionally empty audio_intentions IS valid
  const emptyValid = parseAndValidateStoryboard(
    makeBaseStoryboardPayload({
      audio_intentions: [],
      resolved_audio_plan: {
        schema_version: 1,
        resolution_mode: "local_only",
        auto_discovery_enabled: false,
        resolved_at: "2026-12-01T10:00:00Z",
        context_constraints: [],
        items: [],
        warnings: [],
      },
    })
  );
  assert.ok(emptyValid);
  assert.equal(emptyValid.isValid, true);
  assert.deepEqual(emptyValid.audio_intentions, []);
  assert.deepEqual(emptyValid.resolved_audio_plan?.items, []);

  // 4. Direct parseAndValidateStoryboardAudio check on malformed item
  const directInvalid = parseAndValidateStoryboardAudio(
    { audio_intentions: [{}] },
    SAMPLE_SCENES
  );
  assert.equal(directInvalid.isValid, false);
  assert.ok(directInvalid.validationErrors.length > 0);
});

test("Phase 3F — Duplicate intention IDs and invalid repeat_anchors are rejected", () => {
  const base = createDefaultAudioIntention("sfx", [], 1);
  base.description = "Wooden creak";
  const dup = { ...base };
  const errs = validateAudioIntentionsList([base, dup], SAMPLE_SCENES);
  assert.ok(errs.some((e) => e.includes("Duplicate audio intention_id")));

  const badRepeat: AudioIntention = {
    ...base,
    playback: {
      behavior: "repeated_events",
      duration_mode: "natural",
      preserve_transient_decay: true,
      allow_looping: false,
      repeat_count: 2,
      repeat_anchors: [
        { kind: "entire_video", offset_seconds: 0 },
        { kind: "scene_start", scene_index: 1, offset_seconds: 0 },
      ],
    },
  };
  const repeatErrs = validateAudioIntention(badRepeat, SAMPLE_SCENES);
  assert.ok(repeatErrs.some((e) => e.includes("cannot use broad span 'entire_video'")));
});

// ============================================================================
// 4. Grouping, Unresolved / Omitted Statuses & Render Mix Correlation
// ============================================================================

test("Phase 3F — Categorization, unresolved statuses, and render mix correlation", () => {
  const music = createDefaultAudioIntention("music", [], 1);
  music.description = "Subtle tense strings";
  const amb = createDefaultAudioIntention("ambience", [music], 1);
  amb.description = "Harbor wind";
  const sfx = createDefaultAudioIntention("sfx", [music, amb], 2);
  sfx.description = "Heavy splash";

  const resolvedPlan: ResolvedAudioPlan = {
    schema_version: 1,
    resolution_mode: "local_only",
    auto_discovery_enabled: false,
    resolved_at: "2026-12-01T10:00:00Z",
    context_constraints: ["historical_1919"],
    warnings: [],
    items: [
      {
        intention: music,
        status: "resolved",
        selected_asset_id: "asset_music_1",
        selected_asset_path: "music/dark_strings_loop.wav",
        selected_asset_checksum: "abc",
        selected_asset_duration_seconds: 32.0,
        selection_rationale: "Matched tense historical mood",
        match_score: 0.89,
        used_creative_substitution: false,
        quality_warnings: [],
        discovery_attempted: false,
        reused_previous_selection: false,
      },
      {
        intention: amb,
        status: "unresolved_context_incompatible",
        selection_rationale: "Rejected modern traffic ambience",
        used_creative_substitution: false,
        quality_warnings: [],
        unresolved_reason: "Only modern harbor recordings matched; blocked by historical_1919",
        discovery_attempted: false,
        reused_previous_selection: false,
      },
      {
        intention: sfx,
        status: "omitted_silence",
        selection_rationale: "Intentional silence requested",
        used_creative_substitution: false,
        quality_warnings: [],
        discovery_attempted: false,
        reused_previous_selection: false,
      },
    ],
  };

  const grouped = groupAudioIntentionsByCategory([music, amb, sfx], resolvedPlan);
  assert.equal(grouped.music.length, 1);
  assert.equal(grouped.ambience.length, 1);
  assert.equal(grouped.sfx.length, 1);
  assert.equal(
    deriveAssetDisplayName("asset_music_1", "music/dark_strings_loop.wav"),
    "Dark Strings Loop"
  );
  assert.equal(getResolutionStatusDisplay("resolved").isResolved, true);
  assert.equal(
    getResolutionStatusDisplay("unresolved_context_incompatible").isUnresolved,
    true
  );
  assert.equal(getResolutionStatusDisplay("omitted_silence").isOmittedSilence, true);

  const audioMix: AudioMixTelemetry = {
    status: "mixed",
    planned_count: 3,
    processed_count: 1,
    mixed_count: 1,
    omitted_count: 2,
    fallback_used: false,
    clip_gains: [
      {
        placement_id: music.intention_id,
        bus: "music",
        asset_id: "asset_music_1",
        asset_checksum: "abc",
        prominence: "background",
        level_metric: "processed_lufs",
        measured_level_db: -22.0,
        target_level_db: -30.0,
        max_concurrent_on_bus: 1,
        overlap_attenuation_db: 0,
        applied_gain_db: -8.0,
        headroom_clamped: false,
        boost_clamped: false,
      },
    ],
    omissions: [
      {
        placement_id: amb.intention_id,
        intention_id: amb.intention_id,
        reason_code: "unresolved_in_plan",
        reason: "Unresolved context incompatible",
      },
    ],
  };

  assert.equal(
    correlateIntentionWithRenderMix(music.intention_id, resolvedPlan.items[0], audioMix).state,
    "mixed"
  );
  assert.equal(
    correlateIntentionWithRenderMix(amb.intention_id, resolvedPlan.items[1], audioMix).state,
    "omitted"
  );
  assert.equal(
    correlateIntentionWithRenderMix(sfx.intention_id, resolvedPlan.items[2], audioMix).state,
    "pending"
  );

  // Narration-only fallback is explicitly flagged as fallback, never as mixed
  const fbDisplay = getMixStatusDisplay("fallback_narration_only");
  assert.equal(fbDisplay.isFallback, true);
  assert.equal(fbDisplay.isMixed, false);
});

// ============================================================================
// 5. Audio Regeneration API & HTTP 409 / Jobs Handling
// ============================================================================

test("Phase 3F — api.videos.regenerateAudio supports all 3 modes and handles HTTP 409", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method || "GET",
        body: typeof init?.body === "string" ? init.body : undefined,
      });

      if (String(input).endsWith("/jobs")) {
        return new Response(
          JSON.stringify([
            {
              id: "job-1",
              video_id: "vid-1",
              step_name: "render",
              status: "queued",
              run_all: false,
              attempts: 0,
              max_attempts: 3,
              scheduled_at: "2026-12-01T10:00:00Z",
              started_at: null,
              finished_at: null,
              worker_id: null,
              error: null,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (calls.length === 4) {
        return new Response(
          JSON.stringify({
            detail: "Audio-only regeneration unavailable: visual motion changed.",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          id: "vid-1",
          channel_id: "ch-1",
          topic: "Molasses Flood",
          description: null,
          status: "in_progress",
          created_at: "2026-12-01T09:00:00Z",
          steps: [],
        }),
        { status: 202, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    // 1. remix
    await api.videos.regenerateAudio("vid-1", { mode: "remix", force_refresh: false });
    // 2. re_resolve
    await api.videos.regenerateAudio("vid-1", { mode: "re_resolve", force_refresh: true });
    // 3. update_intentions
    const customIntention = createDefaultAudioIntention("sfx", [], 1);
    customIntention.description = "Creaking beam";
    await api.videos.regenerateAudio("vid-1", {
      mode: "update_intentions",
      audio_intentions: [customIntention],
    });

    assert.equal(calls[0].url, "/api/videos/vid-1/audio/regenerate");
    assert.equal(calls[0].method, "POST");
    assert.equal(JSON.parse(calls[0].body!).mode, "remix");
    assert.equal(JSON.parse(calls[1].body!).mode, "re_resolve");
    assert.equal(JSON.parse(calls[2].body!).mode, "update_intentions");
    assert.equal(JSON.parse(calls[2].body!).audio_intentions.length, 1);

    // 4. HTTP 409 conflict propagation
    await assert.rejects(
      () => api.videos.regenerateAudio("vid-1", { mode: "remix" }),
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 409 &&
        err.message.includes("visual motion changed")
    );

    // 5. listJobs
    const jobs = await api.videos.listJobs("vid-1");
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].step_name, "render");
    assert.equal(jobs[0].status, "queued");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ============================================================================
// 6. Generation-Aware Cache Invalidation & Captioned Reuse
// ============================================================================

test("Phase 3F — Cache keys change on remix even when audio_plan_identity_hash is unchanged", () => {
  const baseRemux: AudioRemuxTelemetry = {
    execution_mode: "audio_only_remux",
    regeneration_mode: "remix",
    audio_plan_identity_hash: "plan-hash-identical",
    visual_render_identity_hash: "vis-hash-1",
    reused_uncaptioned_source_sha256: "u-sha-1",
    video_stream_preserved: true,
    reused_captioned: true,
    reused_captioned_source_sha256: "c-sha-1",
    captioned_video_stream_preserved: true,
    captioned_audio_stream_identical: true,
    captioned_video_path: "/storage/vid-1/generations/subtitles_audio_aaa_111.mp4",
    encoded_audio_stream_hash: "aac-hash-1",
    aac_correction_applied_db: 0,
    aac_encode_attempts: 1,
    remux_elapsed_seconds: 1.5,
    warnings: [],
  };

  const renderStep1: StepOut = {
    name: "render",
    position: 7,
    status: "done",
    finished_at: "2026-12-01T10:00:00Z",
    revisions_count: 1,
    user_prompt: null,
    error: null,
    started_at: null,
    output: {
      render: {
        video_path: "/storage/vid-1/generations/render_audio_aaa_111.mp4",
        audio_remux: baseRemux,
      },
      meta: {
        execution_id: "exec-1",
        audio_plan_identity_hash: "plan-hash-identical",
      },
    },
  };

  const subStep1: StepOut = {
    name: "subtitles",
    position: 8,
    status: "done",
    finished_at: "2026-12-01T10:01:00Z",
    revisions_count: 1,
    user_prompt: null,
    error: null,
    started_at: null,
    output: {
      subtitles: {
        segments: [],
        captioned_video_path: "/storage/vid-1/generations/subtitles_audio_aaa_111.mp4",
        alignment_hash: "align-1",
      },
      meta: {
        captioned_burned: true,
        audio_remuxed: true,
        alignment_hash: "align-1",
      },
    },
  };

  // Second remix with SAME audio_plan_identity_hash produces new paths + execution_id + stream hash
  const renderStep2: StepOut = {
    ...renderStep1,
    finished_at: "2026-12-01T10:05:00Z",
    revisions_count: 2,
    output: {
      render: {
        video_path: "/storage/vid-1/generations/render_audio_aaa_222.mp4",
        audio_remux: {
          ...baseRemux,
          encoded_audio_stream_hash: "aac-hash-2",
          captioned_video_path: "/storage/vid-1/generations/subtitles_audio_aaa_222.mp4",
          remux_elapsed_seconds: 1.4,
        },
      },
      meta: {
        execution_id: "exec-2",
        audio_plan_identity_hash: "plan-hash-identical",
      },
    },
  };

  const subStep2: StepOut = {
    ...subStep1,
    output: {
      subtitles: {
        segments: [],
        captioned_video_path: "/storage/vid-1/generations/subtitles_audio_aaa_222.mp4",
        alignment_hash: "align-1",
      },
      meta: {
        captioned_burned: true,
        audio_remuxed: true,
        alignment_hash: "align-1",
      },
    },
  };

  const v1 = computeUncaptionedVideoVersion(renderStep1);
  const v2 = computeUncaptionedVideoVersion(renderStep2);
  assert.notEqual(v1, v2);

  const cv1 = computeCaptionedVideoVersion({ renderStep: renderStep1, subtitlesStep: subStep1 });
  const cv2 = computeCaptionedVideoVersion({ renderStep: renderStep2, subtitlesStep: subStep2 });
  assert.notEqual(cv1, cv2);
});

// ============================================================================
// 7. Invalidation & UI Source Integration Guards
// ============================================================================

test("Phase 3F — Invalidation evaluation and beat motion editing regression", () => {
  // Motion edit preserves sibling beats and audio_intentions structure on storyboard
  const updatedScenes = updateBeatInScene(SAMPLE_SCENES, 1, "beat_1_1", {
    motion: { movement: "pull_out", intensity: "dramatic", focal_x: 0.5, focal_y: 0.42 },
  });
  assert.equal(updatedScenes[0].visual_beats?.[0].motion?.movement, "pull_out");
  assert.equal(updatedScenes[0].visual_beats?.[1].motion?.movement, "static");

  // Render staleness triggers when render is marked stale after audio-only edit
  const staleRender: StepOut = {
    name: "render",
    position: 7,
    status: "stale",
    finished_at: "2026-12-01T10:00:00Z",
    started_at: null,
    output: {},
    user_prompt: null,
    error: null,
  };
  assert.equal(
    evaluateRenderStaleness({ renderStep: staleRender, allSteps: [staleRender] }),
    true
  );

  assert.equal(
    formatTimingAnchor({
      kind: "beat_start",
      scene_index: 1,
      beat_id: "beat_1_1",
      offset_seconds: 0.5,
    }),
    "Beat beat_1_1 (Scene 1) Start (+0.5s)"
  );
});

test("Phase 3F — Component source verification for duplicate-submit guard, stale blocking, and telemetry", () => {
  assert.equal(AUDIO_REGENERATION_MODE_INFO.remix.label, "Mix the sound again");
  assert.equal(AUDIO_REGENERATION_MODE_INFO.re_resolve.label, "Choose sounds again");
  assert.equal(AUDIO_REGENERATION_MODE_INFO.update_intentions.label, "Save and update the sound");

  const regenSrc = fs.readFileSync(
    path.resolve("src/components/AudioRegenerationControls.tsx"),
    "utf-8"
  );
  assert.ok(regenSrc.includes("inFlightRef.current"));
  assert.ok(regenSrc.includes("AUDIO_REGENERATION_MODE_INFO.remix.label"));
  assert.ok(regenSrc.includes("AUDIO_REGENERATION_MODE_INFO.re_resolve.label"));
  assert.ok(regenSrc.includes("AUDIO_REGENERATION_MODE_INFO.update_intentions.label"));
  assert.ok(regenSrc.includes("isAudioDirectionStale"));

  const videoPageSrc = fs.readFileSync(
    path.resolve("src/app/videos/[id]/page.tsx"),
    "utf-8"
  );
  assert.ok(videoPageSrc.includes("isStoryboardAudioDirectionStale"));
  assert.ok(videoPageSrc.includes("video-jobs"));
  assert.ok(videoPageSrc.includes("renderStepStatus"));

  const playerSrc = fs.readFileSync(
    path.resolve("src/components/VideoPlayer.tsx"),
    "utf-8"
  );
  assert.ok(playerSrc.includes("computeUncaptionedVideoVersion"));
  assert.ok(playerSrc.includes("computeCaptionedVideoVersion"));
  assert.ok(playerSrc.includes("!isCaptionedOutdated && isCaptionedReady"));
  assert.ok(playerSrc.includes("!isRenderOutdated && isCleanRenderReady"));
});
