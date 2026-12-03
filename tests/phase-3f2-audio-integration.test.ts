import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { ApiError, api } from "../src/lib/api.ts";
import { createDefaultAudioIntention } from "../src/lib/audio.ts";
import { AudioPreviewController } from "../src/lib/audio-preview.ts";
import { ObjectUrlRegistry } from "../src/lib/object-url.ts";
import {
  buildExecutedTimelineModel,
  collectUniqueResolvedAssetIds,
  isAacPeakOvershoot,
} from "../src/lib/audio-timeline.ts";
import type {
  AudioIntention,
  AudioLibraryListOut,
  AudioMixTelemetry,
  AudioRemuxTelemetry,
  ExecutedAudioTimeline,
  ResolvedAudioPlan,
} from "../src/lib/types.ts";

function installMockWindowStorage(token: string | null) {
  const store = new Map<string, string>();
  if (token) {
    store.set("shorts_studio_auth_token", token);
  }
  const origWindow = (globalThis as Record<string, unknown>).window;
  const origLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  let redirectedTo = "";

  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };

  (globalThis as Record<string, unknown>).window = {
    localStorage: mockStorage,
    location: {
      pathname: "/videos/vid-1",
      get href() {
        return redirectedTo || "http://localhost:3000/videos/vid-1";
      },
      set href(v: string) {
        redirectedTo = v;
      },
    },
  };
  (globalThis as Record<string, unknown>).localStorage = mockStorage;

  return {
    getRedirectedTo: () => redirectedTo,
    restore: () => {
      (globalThis as Record<string, unknown>).window = origWindow;
      (globalThis as Record<string, unknown>).localStorage = origLocalStorage;
    },
  };
}

function makeIntention(id: string, type: AudioIntention["asset_type"] = "sfx"): AudioIntention {
  return {
    ...createDefaultAudioIntention(type, [], 1),
    intention_id: id,
  };
}

// ============================================================================
// 1. Audio Library & Regenerate Audio Plan API Contracts
// ============================================================================

test("Phase 3F.2 — api.audioLibrary builds exact query params and sends Bearer auth without token in URL", async () => {
  const env = installMockWindowStorage("jwt-secret-token");
  const origFetch = globalThis.fetch;
  const requests: Array<{ url: string; headers: Headers; method: string }> = [];

  const sampleList: AudioLibraryListOut = {
    total: 1,
    eligible_count: 1,
    excluded_count: 0,
    auto_discovery_enabled: false,
    items: [
      {
        id: "sfx_thud_01",
        name: "Heavy Metal Thud",
        asset_type: "sfx",
        description: "Low resonant impact thud",
        tags: ["impact", "metal"],
        moods: ["tense"],
        environments: ["industrial"],
        events: ["impact"],
        energy: "high",
        creative_uses: ["transition impact"],
        duration_seconds: 1.8,
        format: "wav",
        sample_rate: 48000,
        channels: 2,
        file_size_bytes: 172800,
        checksum: "abc123",
        loudness: {
          integrated_lufs: -18.2,
          true_peak_dbtp: -3.1,
          sample_peak_dbfs: -3.2,
          rms_dbfs: -20.0,
        },
        loop_suitable: false,
        loop_verified: false,
        loop_points: null,
        usable_regions: [
          {
            start_sec: 0,
            end_sec: 1.8,
            description: "Full thud hit",
            event_identity: "metal_thud",
            quality_limitations: [],
            verification_status: "verified",
          },
        ],
        quality_notes: [],
        license: {
          license_id: "CC0-1.0",
          source_provider: "Freesound",
          creator: "SoundMaker",
          commercial_use_allowed: true,
          attribution_required: false,
          attribution_text: null,
          verification_status: "verified",
        },
        eligible_for_production: true,
        exclusion_reason: null,
        available_on_disk: true,
        preview_url: "/api/audio-library/assets/sfx_thud_01/preview",
      },
    ],
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    requests.push({ url, headers, method: init?.method || "GET" });

    if (url.includes("/preview")) {
      return new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "X-Audio-Asset-Eligible": "true",
        },
      });
    }
    return new Response(JSON.stringify(sampleList), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const res = await api.audioLibrary.listAssets({
      q: "thud",
      asset_type: "sfx",
      eligible_only: true,
      mood: "tense",
      environment: "industrial",
      tag: "impact",
      loop_suitable: false,
      ids: ["sfx_thud_01", "mus_ambient_02"],
      limit: 20,
      offset: 0,
    });
    assert.equal(res.total, 1);
    assert.equal(res.items[0].id, "sfx_thud_01");

    assert.equal(requests.length, 1);
    const reqUrl = new URL(requests[0].url, "http://localhost:3000");
    assert.equal(reqUrl.pathname, "/api/audio-library/assets");
    assert.equal(reqUrl.searchParams.get("q"), "thud");
    assert.equal(reqUrl.searchParams.get("asset_type"), "sfx");
    assert.equal(reqUrl.searchParams.get("eligible_only"), "true");
    assert.equal(reqUrl.searchParams.get("mood"), "tense");
    assert.equal(reqUrl.searchParams.get("environment"), "industrial");
    assert.equal(reqUrl.searchParams.get("tag"), "impact");
    assert.equal(reqUrl.searchParams.get("loop_suitable"), "false");
    assert.equal(reqUrl.searchParams.get("ids"), "sfx_thud_01,mus_ambient_02");
    assert.equal(reqUrl.searchParams.get("limit"), "20");
    assert.equal(reqUrl.searchParams.get("offset"), "0");
    assert.equal(requests[0].headers.get("Authorization"), "Bearer jwt-secret-token");

    // Preview request uses Bearer header and NEVER leaks token into query params
    const blob = await api.audioLibrary.getPreviewBlob("sfx_thud_01");
    assert.ok(blob.size > 0);
    assert.equal(requests[1].url, "/api/audio-library/assets/sfx_thud_01/preview");
    assert.equal(requests[1].url.includes("jwt-secret-token"), false);
    assert.equal(requests[1].headers.get("Authorization"), "Bearer jwt-secret-token");
  } finally {
    globalThis.fetch = origFetch;
    env.restore();
  }
});

test("Phase 3F.2 — api.videos.regenerateAudioPlan targets /audio/plan/regenerate and surfaces 409", async () => {
  const env = installMockWindowStorage("jwt-secret");
  const origFetch = globalThis.fetch;
  let capturedBody = "";
  let capturedPath = "";
  let returnConflict = false;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedPath = String(input);
    capturedBody = typeof init?.body === "string" ? init.body : "";
    if (returnConflict) {
      return new Response(JSON.stringify({ detail: "Another job is currently active." }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({
        id: "vid-1",
        channel_id: "ch-1",
        topic: "Test",
        status: "running",
        created_at: "2026-12-03T00:00:00Z",
        steps: [],
      }),
      { status: 202, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const ok = await api.videos.regenerateAudioPlan("vid-1", {
      prompt: "Sparse piano only",
      force_refresh: true,
      change_summary: "UI tweak",
    });
    assert.equal(ok.id, "vid-1");
    assert.equal(capturedPath, "/api/videos/vid-1/audio/plan/regenerate");
    assert.deepEqual(JSON.parse(capturedBody), {
      prompt: "Sparse piano only",
      force_refresh: true,
      change_summary: "UI tweak",
    });

    returnConflict = true;
    await assert.rejects(
      () => api.videos.regenerateAudioPlan("vid-1", { force_refresh: false }),
      (err: unknown) => err instanceof ApiError && err.status === 409
    );
  } finally {
    globalThis.fetch = origFetch;
    env.restore();
  }
});

// ============================================================================
// 2. Authenticated AudioPreviewController Lifecycle
// ============================================================================

test("Phase 3F.2 — AudioPreviewController loads on demand, enforces single active preview, cancels outdated requests, and revokes blob URLs", async () => {
  const revoked: string[] = [];
  let urlCounter = 0;
  const origUrl = globalThis.URL;

  const mockUrlClass = {
    ...origUrl,
    createObjectURL: () => `blob:test/${++urlCounter}`,
    revokeObjectURL: (u: string) => {
      revoked.push(u);
    },
  };
  (globalThis as Record<string, unknown>).URL = mockUrlClass;

  const registry = new ObjectUrlRegistry();
  const aborts: string[] = [];
  const resolvers: Record<string, { resolve: (b: Blob) => void; reject: (e: unknown) => void }> = {};

  const fetcher = (assetId: string, signal?: AbortSignal) =>
    new Promise<Blob>((resolve, reject) => {
      resolvers[assetId] = { resolve, reject };
      signal?.addEventListener("abort", () => {
        aborts.push(assetId);
        reject(new DOMException("Aborted", "AbortError"));
      });
    });

  const controller = new AudioPreviewController(fetcher, registry);

  try {
    // Initially idle — zero background downloads
    assert.equal(controller.getSnapshot().status, "idle");
    assert.equal(Object.keys(resolvers).length, 0);

    // Start preview for asset A (loading)
    const pA = controller.requestPlay("asset_a", 5);
    assert.equal(controller.getSnapshot().activeAssetId, "asset_a");
    assert.equal(controller.getSnapshot().status, "loading");

    // Immediately switch to asset B before A resolves -> A must be aborted cleanly
    const pB = controller.requestPlay("asset_b", 6);
    assert.deepEqual(aborts, ["asset_a"]);
    assert.equal(controller.getSnapshot().activeAssetId, "asset_b");
    assert.equal(controller.getSnapshot().status, "loading");

    // Finish B -> objectUrl allocated and status becomes playing
    resolvers["asset_b"].resolve(new Blob(["audio-b"], { type: "audio/mpeg" }));
    await Promise.all([pA, pB]);

    const snapB = controller.getSnapshot();
    assert.equal(snapB.activeAssetId, "asset_b");
    assert.equal(snapB.status, "playing");
    assert.equal(snapB.objectUrl, "blob:test/1");

    // Switch to asset C -> previous blob URL for B revoked cleanly
    const pC = controller.requestPlay("asset_c", 4);
    resolvers["asset_c"].resolve(new Blob(["audio-c"], { type: "audio/mpeg" }));
    await pC;

    const snapC = controller.getSnapshot();
    assert.equal(snapC.activeAssetId, "asset_c");
    assert.equal(snapC.status, "playing");
    assert.equal(snapC.objectUrl, "blob:test/2");
    assert.ok(revoked.includes("blob:test/1"));

    // Pause and resume reuses blob without re-fetching
    const prevFetchCount = Object.keys(resolvers).length;
    controller.pause("asset_c");
    assert.equal(controller.getSnapshot().status, "paused");
    await controller.requestPlay("asset_c");
    assert.equal(controller.getSnapshot().status, "playing");
    assert.equal(Object.keys(resolvers).length, prevFetchCount);

    // Stop cleans up final object URL
    controller.stop();
    assert.equal(controller.getSnapshot().status, "idle");
    assert.ok(revoked.includes("blob:test/2"));
  } finally {
    (globalThis as Record<string, unknown>).URL = origUrl;
  }
});

test("Phase 3F.2 — AudioPreviewController surfaces error state cleanly on missing or unauthorized preview", async () => {
  const registry = new ObjectUrlRegistry();
  const controller = new AudioPreviewController(async () => {
    throw new ApiError(404, "Asset preview unavailable on disk.", "missing_file");
  }, registry);

  await controller.requestPlay("missing_asset");
  const snap = controller.getSnapshot();
  assert.equal(snap.status, "error");
  assert.equal(snap.activeAssetId, "missing_asset");
  assert.match(snap.error || "", /404|unavailable|missing/i);
});

// ============================================================================
// 3. Batch Hydration Helper & Timeline Track Model
// ============================================================================

test("Phase 3F.2 — collectUniqueResolvedAssetIds deduplicates and ignores unresolved/omitted items", () => {
  const plan: ResolvedAudioPlan = {
    schema_version: 1,
    resolution_mode: "local_only",
    auto_discovery_enabled: false,
    resolved_at: "2026-12-03T00:00:00Z",
    context_constraints: [],
    warnings: [],
    items: [
      {
        intention: makeIntention("i1", "music"),
        status: "resolved",
        selected_asset_id: "mus_cinematic_01",
        selection_rationale: "Good match",
        used_creative_substitution: false,
        quality_warnings: [],
        discovery_attempted: false,
        reused_previous_selection: false,
      },
      {
        intention: makeIntention("i2", "sfx"),
        status: "resolved",
        selected_asset_id: "sfx_whoosh_01",
        selection_rationale: "Good match",
        used_creative_substitution: false,
        quality_warnings: [],
        discovery_attempted: false,
        reused_previous_selection: false,
      },
      {
        intention: makeIntention("i3", "sfx"),
        status: "resolved",
        selected_asset_id: "sfx_whoosh_01", // duplicate
        selection_rationale: "Good match",
        used_creative_substitution: false,
        quality_warnings: [],
        discovery_attempted: false,
        reused_previous_selection: false,
      },
      {
        intention: makeIntention("i4", "ambience"),
        status: "unresolved_no_match",
        selected_asset_id: "should_ignore",
        selection_rationale: "",
        used_creative_substitution: false,
        quality_warnings: [],
        discovery_attempted: false,
        reused_previous_selection: false,
      },
      {
        intention: makeIntention("i5", "sfx"),
        status: "omitted_silence",
        selected_asset_id: null,
        selection_rationale: "",
        used_creative_substitution: false,
        quality_warnings: [],
        discovery_attempted: false,
        reused_previous_selection: false,
      },
    ],
  };

  assert.deepEqual(collectUniqueResolvedAssetIds(plan), [
    "mus_cinematic_01",
    "sfx_whoosh_01",
  ]);
});

test("Phase 3F.2 — buildExecutedTimelineModel stacks overlapping occurrences and preserves repeated SFX independently", () => {
  const timeline: ExecutedAudioTimeline = {
    schema_version: 1,
    status: "mixed",
    narration_duration_seconds: 18.0,
    output_video_duration_seconds: 20.0,
    planned_count: 3,
    resolved_count: 2,
    processed_count: 4,
    mixed_count: 3,
    omitted_count: 1,
    fallback_used: false,
    fallback_reason: null,
    placements: [
      {
        placement_id: "pl_mus_1",
        intention_id: "mus_1",
        asset_id: "mus_bed_01",
        category: "music",
        status: "mixed",
        timeline_start_seconds: 0.0,
        timeline_end_seconds: 20.0,
        source_start_seconds: 5.0,
        source_end_seconds: 15.0,
        playback_behavior: "loop_or_extend",
        loop_applied: true,
        loop_cycles: 2,
        loop_verified: true,
        applied_gain_db: -22.5,
        prominence: "background",
      },
      {
        placement_id: "pl_sfx_occ1",
        intention_id: "sfx_rep",
        occurrence_id: "occ_1",
        occurrence_index: 1,
        asset_id: "sfx_ding_01",
        category: "sfx",
        status: "mixed",
        timeline_start_seconds: 4.0,
        timeline_end_seconds: 6.5,
        source_start_seconds: 0.0,
        source_end_seconds: 2.5,
        playback_behavior: "repeated_events",
        loop_applied: false,
        loop_cycles: 0,
        loop_verified: false,
        applied_gain_db: -8.0,
        prominence: "featured",
      },
      {
        placement_id: "pl_sfx_occ2",
        intention_id: "sfx_rep",
        occurrence_id: "occ_2",
        occurrence_index: 2,
        asset_id: "sfx_ding_01",
        category: "sfx",
        status: "mixed",
        timeline_start_seconds: 5.5, // overlaps occ 1
        timeline_end_seconds: 8.0,
        source_start_seconds: 0.0,
        source_end_seconds: 2.5,
        playback_behavior: "repeated_events",
        loop_applied: false,
        loop_cycles: 0,
        loop_verified: false,
        applied_gain_db: -8.0,
        prominence: "featured",
      },
      {
        placement_id: "pl_amb_omitted",
        intention_id: "amb_1",
        asset_id: "amb_rain_01",
        category: "ambience",
        status: "omitted",
        omission_reason_code: "zero_length_interval",
        omission_reason: "Anchor duration shorter than fade threshold",
        loop_applied: false,
        loop_cycles: 0,
        loop_verified: false,
      },
    ],
  };

  const model = buildExecutedTimelineModel(timeline);
  assert.equal(model.narrationDurationSeconds, 18.0);
  assert.equal(model.outputDurationSeconds, 20.0);
  assert.equal(model.narrationWidthPercent, 90);
  assert.equal(model.isIntentionallyEmpty, false);
  assert.equal(model.isNarrationOnlyFallback, false);
  assert.equal(model.mixedPlacements.length, 3);
  assert.equal(model.omittedPlacements.length, 1);
  assert.equal(model.omittedPlacements[0].omission_reason_code, "zero_length_interval");

  const musicTrack = model.tracks.find((t) => t.category === "music")!;
  assert.equal(musicTrack.lanes.length, 1);
  assert.equal(musicTrack.lanes[0][0].placement.loop_applied, true);
  assert.equal(musicTrack.lanes[0][0].placement.loop_cycles, 2);

  const sfxTrack = model.tracks.find((t) => t.category === "sfx")!;
  // Overlapping SFX occurrences MUST stack onto 2 separate lanes
  assert.equal(sfxTrack.placementsCount, 2);
  assert.equal(sfxTrack.lanes.length, 2);
  assert.equal(sfxTrack.lanes[0][0].placement.occurrence_index, 1);
  assert.equal(sfxTrack.lanes[1][0].placement.occurrence_index, 2);
});

test("Phase 3F.2 — buildExecutedTimelineModel differentiates intentionally empty vs narration-only fallback", () => {
  const emptyTl: ExecutedAudioTimeline = {
    schema_version: 1,
    status: "intentionally_silent",
    narration_duration_seconds: 15.0,
    output_video_duration_seconds: 15.0,
    planned_count: 0,
    resolved_count: 0,
    processed_count: 0,
    mixed_count: 0,
    omitted_count: 0,
    fallback_used: false,
    placements: [],
  };
  const emptyModel = buildExecutedTimelineModel(emptyTl);
  assert.equal(emptyModel.isIntentionallyEmpty, true);
  assert.equal(emptyModel.isNarrationOnlyFallback, false);

  const fallbackTl: ExecutedAudioTimeline = {
    schema_version: 1,
    status: "fallback_narration_only",
    narration_duration_seconds: 15.0,
    output_video_duration_seconds: 15.0,
    planned_count: 2,
    resolved_count: 2,
    processed_count: 2,
    mixed_count: 0,
    omitted_count: 2,
    fallback_used: true,
    fallback_reason: "FFmpeg filtergraph error",
    placements: [],
  };
  const fallbackModel = buildExecutedTimelineModel(fallbackTl);
  assert.equal(fallbackModel.isIntentionallyEmpty, false);
  assert.equal(fallbackModel.isNarrationOnlyFallback, true);
});

test("Phase 3F.2 — isAacPeakOvershoot flags remaining AAC overshoot accurately", () => {
  const remuxOvershoot: AudioRemuxTelemetry = {
    execution_mode: "audio_only_remux",
    regeneration_mode: "remix",
    audio_plan_identity_hash: "h1",
    visual_render_identity_hash: "h2",
    reused_uncaptioned_source_sha256: "s1",
    video_stream_preserved: true,
    reused_captioned: true,
    encoded_audio_stream_hash: "e1",
    aac_correction_applied_db: -0.4,
    aac_encode_attempts: 2,
    aac_peak_within_ceiling: false,
    aac_remaining_overshoot_db: 0.32,
    remux_elapsed_seconds: 1.2,
    warnings: [],
  };
  const mixTelemetry: AudioMixTelemetry = {
    status: "mixed",
    planned_count: 1,
    resolved_count: 1,
    processed_count: 1,
    mixed_count: 1,
    omitted_count: 0,
    fallback_used: false,
    final_encoded_measurements: {
      integrated_lufs: -14.1,
      true_peak_dbtp: -0.68,
      rms_dbfs: -18.0,
      duration_seconds: 15,
      sample_count: 720000,
      sample_rate: 48000,
      channels: 2,
    },
  };

  const overshoot = isAacPeakOvershoot(remuxOvershoot, mixTelemetry);
  assert.equal(overshoot.exceeded, true);
  assert.equal(overshoot.overshootDb, 0.32);
  assert.equal(overshoot.encodedPeakDbtp, -0.68);

  const ok = isAacPeakOvershoot(
    { ...remuxOvershoot, aac_peak_within_ceiling: true, aac_remaining_overshoot_db: 0 },
    {
      ...mixTelemetry,
      final_encoded_measurements: {
        integrated_lufs: -14.2,
        true_peak_dbtp: -1.15,
        rms_dbfs: -18.1,
        duration_seconds: 15,
        sample_count: 720000,
        sample_rate: 48000,
        channels: 2,
      },
    }
  );
  assert.equal(ok.exceeded, false);
});

// ============================================================================
// 4. Component & Source Guardrails Verification
// ============================================================================

test("Phase 3F.2 — Source integrity: Navigation, Audio Library Browser, Preview Player, and Regeneration Flows", () => {
  const root = process.cwd();
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

  const navbar = read("src/components/Navbar.tsx");
  assert.match(navbar, /href="\/audio-library"/);
  assert.match(navbar, /Audio Library/);

  const libraryPage = read("src/app/audio-library/page.tsx");
  assert.match(libraryPage, /AuthGuard/);
  assert.match(libraryPage, /AudioLibraryBrowser/);

  const browser = read("src/components/AudioLibraryBrowser.tsx");
  assert.match(browser, /api\.audioLibrary\.listAssets/);
  assert.match(browser, /api\.audioLibrary\.getAsset/);
  assert.match(browser, /AudioPreviewPlayer/);
  assert.match(browser, /Excluded from Production/);
  // No forbidden manual override / upload / deletion controls
  assert.doesNotMatch(browser, /<input[^>]+type=["']file["']/);
  assert.doesNotMatch(browser, /manual override/i);

  const previewPlayer = read("src/components/AudioPreviewPlayer.tsx");
  assert.match(previewPlayer, /audioPreviewController/);
  assert.match(previewPlayer, /Original source recording/);

  const sbSection = read("src/components/StoryboardAudioSection.tsx");
  assert.match(sbSection, /selected_asset_summary/);
  assert.match(sbSection, /collectUniqueResolvedAssetIds/);
  assert.match(sbSection, /api\.audioLibrary\.listAssets/);
  assert.match(sbSection, /AudioPreviewPlayer/);
  assert.match(sbSection, /AudioPlanRegenerateControls/);
  assert.match(sbSection, /AudioLibraryBrowser/);
  assert.doesNotMatch(sbSection, /does not currently expose an audio-planning-only/i);

  const planControls = read("src/components/AudioPlanRegenerateControls.tsx");
  assert.match(planControls, /api\.videos\.regenerateAudioPlan/);
  assert.match(planControls, /_pending_audio_plan_regeneration/);
  assert.match(planControls, /Regenerate AI Audio Plan/);

  const renderSummary = read("src/components/RenderAudioSummary.tsx");
  assert.match(renderSummary, /resolved_count/);
  assert.match(renderSummary, /aac_peak_within_ceiling/);
  assert.match(renderSummary, /aac_remaining_overshoot_db/);
  assert.match(renderSummary, /ExecutedAudioTimelineView/);
  assert.doesNotMatch(renderSummary, /deferred until the backend exposes/i);

  const timelineView = read("src/components/ExecutedAudioTimelineView.tsx");
  assert.match(timelineView, /executed-audio-timeline/);
  assert.match(timelineView, /timeline-track-narration/);
  assert.match(timelineView, /timeline-omitted-placements/);
  assert.match(timelineView, /isStale/);

  const stepPanel = read("src/components/StepDetailPanel.tsx");
  assert.match(stepPanel, /_pending_audio_plan_regeneration/);
  assert.match(stepPanel, /_pending_audio_regeneration/);
  assert.match(stepPanel, /audio_plan_only/);

  const videoPlayer = read("src/components/VideoPlayer.tsx");
  assert.match(videoPlayer, /audio_direction_stale/);
  assert.match(videoPlayer, /isStoryboardAudioDirStale/);
});
