import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type {
  ImageItem,
  StoryboardMeta,
  StoryboardScene,
  VisualBeat,
} from "../src/lib/types.ts";
import {
  ALLOWED_VISUAL_INTENTS,
  ALLOWED_VISUAL_TECHNIQUES,
  isValidVisualIntent,
  isValidVisualTechnique,
} from "../src/lib/types.ts";
import {
  parseAndValidateStoryboard,
  parseVisualBeats,
  resolveBeatImageSource,
  resolveStoryboardBeatImages,
  updateBeatInScene,
} from "../src/lib/storyboard.ts";
import { api } from "../src/lib/api.ts";

test("Phase 1E: 1. Canonical storyboard output with single-beat and multi-beat scenes parses correctly without scene-level shot fields", () => {
  const backendOutput = {
    storyboard: {
      visual_style: "Cinematic realism, anamorphic lens, 35mm film grain",
      style_source: "channel",
      total_seconds: 45.0,
      total_visual_beats: 4,
      subject_anchor: "Deep sea exploratory submersible",
      environment_anchor: "Mariana Trench hydrothermal vents",
      scenes: [
        {
          index: 1,
          narration: "Descending into the oceanic abyss where sunlight never penetrates.",
          est_seconds: 15.0,
          visual_intent: "establishing",
          visual_purpose: "Establish deep-sea descent",
          environment: "Abyssal zone",
          uses_anchor: true,
          entity_bindings: {
            submersible: "Titan-class research vessel",
          },
          transition_from_previous: "establishing",
          // Scene 1 has 1 visual beat (single-beat scene)
          visual_beats: [
            {
              id: "beat_1_1",
              scene_id: "1",
              order: 1,
              narration_text: "Descending into the oceanic abyss where sunlight never penetrates.",
              visual_intent: "establishing",
              visual_technique: "cinematic_illustration",
              visual_description: "Submersible hull descending through midnight blue water into total blackness.",
              image_prompt: "Titan-class research vessel descending into oceanic abyss, volumetric lighting beam, photorealistic 35mm.",
              shot_type: "wide_establishing",
              camera_angle: "extreme_low_angle",
              focal_point: "submersible hull",
              start_time: 0.0,
              end_time: 15.0,
              duration_seconds: 15.0,
              image_strategy: "new_image",
              source_image_id: null,
            },
          ],
        },
        {
          index: 2,
          narration: "Volcanic mineral chimneys blast superheated black smoke into near-freezing water.",
          est_seconds: 30.0,
          visual_intent: "action_event",
          visual_purpose: "Reveal hydrothermal vent field",
          environment: "Hydrothermal vent field",
          uses_anchor: true,
          entity_bindings: {
            vent_field: "Black smoker chimneys",
            submersible: "Titan-class research vessel",
          },
          transition_from_previous: "location_change",
          // Scene 2 has 3 visual beats (multi-beat scene)
          visual_beats: [
            {
              id: "beat_2_1",
              scene_id: "2",
              order: 1,
              narration_text: "Volcanic mineral chimneys blast superheated black smoke",
              visual_intent: "environmental_context",
              visual_technique: "cinematic_illustration",
              visual_description: "Massive towering basalt chimneys billowing thick black mineral plume.",
              image_prompt: "Towering hydrothermal vent chimney billowing black mineral smoke into pitch-black ocean.",
              shot_type: "medium_wide",
              camera_angle: "eye_level",
              focal_point: "chimney apex",
              start_time: 15.0,
              end_time: 25.0,
              duration_seconds: 10.0,
              image_strategy: "new_image",
              source_image_id: null,
            },
            {
              id: "beat_2_2",
              scene_id: "2",
              order: 2,
              narration_text: "into near-freezing water.",
              visual_intent: "detail_focus",
              visual_technique: "physical_close_up",
              visual_description: "Macro shimmering heat distortion where 400C vent fluid meets 2C seawater.",
              image_prompt: "Macro close-up shimmering water optical refractive distortion around jagged mineral orifice.",
              shot_type: "macro_close_up",
              camera_angle: "high_angle",
              focal_point: "vent orifice",
              start_time: 25.0,
              end_time: 35.0,
              duration_seconds: 10.0,
              image_strategy: "new_image",
              source_image_id: null,
            },
            {
              id: "beat_2_3",
              scene_id: "2",
              order: 3,
              narration_text: "sustaining an alien ecosystem that thrives without sunlight.",
              visual_intent: "mechanism_explanation",
              visual_technique: "cutaway",
              visual_description: "Cross section revealing dense white bacterial mats and giant red tube worms.",
              image_prompt: "Cutaway illustration showing chemosynthetic bacterial colonies clinging to mineral spire.",
              shot_type: "cross_section",
              camera_angle: "eye_level",
              focal_point: "tube worm plume",
              start_time: 35.0,
              end_time: 45.0,
              duration_seconds: 10.0,
              image_strategy: "reuse_scene_image",
              source_image_id: "beat_2_1",
            },
          ],
        },
      ],
    },
  };

  const parsed = parseAndValidateStoryboard(backendOutput);
  assert.ok(parsed, "Parsed storyboard should exist");
  assert.equal(parsed.scenes.length, 2);
  assert.equal(parsed.total_seconds, 45.0);
  assert.equal(parsed.total_visual_beats, 4);

  // Scene 1 checks
  const scene1 = parsed.scenes[0];
  assert.equal(scene1.index, 1);
  assert.equal(scene1.narration, "Descending into the oceanic abyss where sunlight never penetrates.");
  assert.equal(scene1.visual_intent, "establishing");
  assert.equal(scene1.environment, "Abyssal zone");
  assert.deepEqual(scene1.entity_bindings, { submersible: "Titan-class research vessel" });
  assert.ok(scene1.visual_beats);
  assert.equal(scene1.visual_beats.length, 1);
  assert.equal(scene1.visual_beats[0].id, "beat_1_1");
  assert.equal(scene1.visual_beats[0].visual_technique, "cinematic_illustration");
  assert.equal(scene1.visual_beats[0].image_strategy, "new_image");

  // Scene 2 checks
  const scene2 = parsed.scenes[1];
  assert.equal(scene2.index, 2);
  assert.equal(scene2.visual_intent, "action_event");
  assert.ok(scene2.visual_beats);
  assert.equal(scene2.visual_beats.length, 3);
  assert.equal(scene2.visual_beats[0].id, "beat_2_1");
  assert.equal(scene2.visual_beats[1].id, "beat_2_2");
  assert.equal(scene2.visual_beats[2].id, "beat_2_3");
  assert.equal(scene2.visual_beats[2].visual_technique, "cutaway");
  assert.equal(scene2.visual_beats[2].source_image_id, "beat_2_1");
});

test("Phase 1E: 2. Multiple visual beats sharing the same scene index preserve distinct beat identities and ordering", () => {
  const rawScene = {
    index: 3,
    narration: "A three-beat scene demonstrating rapid visual pacing.",
    est_seconds: 9.0,
    visual_intent: "human_experience",
    visual_beats: [
      {
        id: "beat_3_1",
        scene_id: "3",
        order: 1,
        narration_text: "First beat fragment",
        visual_intent: "human_experience",
        visual_technique: "cinematic_illustration",
        shot_type: "wide",
        duration_seconds: 3.0,
      },
      {
        id: "beat_3_2",
        scene_id: "3",
        order: 2,
        narration_text: "Second beat fragment",
        visual_intent: "detail_focus",
        visual_technique: "physical_close_up",
        shot_type: "close_up",
        duration_seconds: 3.0,
      },
      {
        id: "beat_3_3",
        scene_id: "3",
        order: 3,
        narration_text: "Third beat fragment",
        visual_intent: "narrative_resolution",
        visual_technique: "in_scene_cue",
        shot_type: "medium",
        duration_seconds: 3.0,
      },
    ],
  };

  const parsed = parseAndValidateStoryboard({ storyboard: { visual_style: "style", scenes: [rawScene] } });
  assert.ok(parsed);
  const scene = parsed.scenes[0];
  assert.equal(scene.index, 3);
  assert.ok(scene.visual_beats);
  assert.equal(scene.visual_beats.length, 3);

  // Each beat retains unique ID and exact order
  assert.equal(scene.visual_beats[0].id, "beat_3_1");
  assert.equal(scene.visual_beats[0].order, 1);
  assert.equal(scene.visual_beats[1].id, "beat_3_2");
  assert.equal(scene.visual_beats[1].order, 2);
  assert.equal(scene.visual_beats[2].id, "beat_3_3");
  assert.equal(scene.visual_beats[2].order, 3);
});

test("Phase 1E: 3. Exact image-to-beat association matches by beat ID, not scene index alone", () => {
  const scenes: StoryboardScene[] = [
    {
      index: 1,
      narration: "Two-beat scene",
      est_seconds: 6.0,
      visual_intent: "establishing",
      visual_beats: [
        {
          id: "beat_1_1",
          order: 1,
          narration_text: "Beat one",
          visual_intent: "establishing",
          image_strategy: "new_image",
        },
        {
          id: "beat_1_2",
          order: 2,
          narration_text: "Beat two",
          visual_intent: "detail_focus",
          image_strategy: "new_image",
        },
      ],
    },
  ];

  // In Phase 1E backend, images are generated per beat, sharing scene index 1 but with distinct beat IDs
  const imageItems: ImageItem[] = [
    {
      index: 1,
      id: "beat_1_1",
      beat_id: "beat_1_1",
      order: 1,
      file: "images/beat_1_1.png",
      prompt: "Prompt for beat 1_1",
      prompt_hash: "hash_1_1",
      reused: false,
      status: "ok",
      model: "imagen-3",
      size: "1024x1536",
      quality: "standard",
      latency_seconds: 2.1,
    },
    {
      index: 1,
      id: "beat_1_2",
      beat_id: "beat_1_2",
      order: 2,
      file: "images/beat_1_2.png",
      prompt: "Prompt for beat 1_2",
      prompt_hash: "hash_1_2",
      reused: false,
      status: "ok",
      model: "imagen-3",
      size: "1024x1536",
      quality: "standard",
      latency_seconds: 2.4,
    },
  ];

  const resolvedMap = resolveStoryboardBeatImages(scenes, { imageItems });

  const beat1Result = resolvedMap.get("beat_1_1");
  assert.ok(beat1Result);
  assert.equal(beat1Result.isAvailable, true);
  assert.equal(beat1Result.resolvedBeatId, "beat_1_1");
  assert.equal(beat1Result.file, "images/beat_1_1.png");
  assert.equal(beat1Result.isReused, false);

  const beat2Result = resolvedMap.get("beat_1_2");
  assert.ok(beat2Result);
  assert.equal(beat2Result.isAvailable, true);
  assert.equal(beat2Result.resolvedBeatId, "beat_1_2");
  assert.equal(beat2Result.file, "images/beat_1_2.png");
  assert.equal(beat2Result.isReused, false);
});

test("Phase 1E: 4. Explicit image reuse accurately links to referenced source_image_id", () => {
  const scenes: StoryboardScene[] = [
    {
      index: 1,
      narration: "A scene with a reused image",
      est_seconds: 8.0,
      visual_intent: "action_event",
      visual_beats: [
        {
          id: "beat_1_1",
          order: 1,
          narration_text: "First shot",
          visual_intent: "action_event",
          image_strategy: "new_image",
        },
        {
          id: "beat_1_2",
          order: 2,
          narration_text: "Second shot reusing first shot",
          visual_intent: "mechanism_explanation",
          image_strategy: "reuse_scene_image",
          source_image_id: "beat_1_1",
        },
      ],
    },
  ];

  const imageItems: ImageItem[] = [
    {
      index: 1,
      id: "beat_1_1",
      beat_id: "beat_1_1",
      order: 1,
      file: "images/beat_1_1.png",
      prompt: "Generated original prompt",
      prompt_hash: "hash_original",
      reused: false,
      status: "ok",
      model: "imagen-3",
      size: "1024x1536",
      quality: "standard",
      latency_seconds: 2.0,
    },
    {
      index: 1,
      id: "beat_1_2",
      beat_id: "beat_1_2",
      order: 2,
      file: "images/beat_1_1.png",
      prompt: "Reused prompt",
      prompt_hash: "hash_original",
      reused: true,
      source_image_id: "beat_1_1",
      status: "ok",
      model: "imagen-3",
      size: "1024x1536",
      quality: "standard",
      latency_seconds: 0.05,
    },
  ];

  const resolvedMap = resolveStoryboardBeatImages(scenes, { imageItems });

  const beat2Result = resolvedMap.get("beat_1_2");
  assert.ok(beat2Result);
  assert.equal(beat2Result.isAvailable, true);
  assert.equal(beat2Result.isReused, true);
  assert.equal(beat2Result.sourceImageId, "beat_1_1");
  assert.equal(beat2Result.file, "images/beat_1_1.png");
});

test("Phase 1E: 5. Beat-level editing preserves exact sibling beats, beat identity, and shared scene context", () => {
  const originalScene: StoryboardScene = {
    index: 1,
    narration: "Shared narrative context that must not be altered by beat editing.",
    est_seconds: 12.0,
    visual_intent: "environmental_context",
    environment: "Volcanic caldera",
    uses_anchor: true,
    entity_bindings: { primary_element: "lava fountain" },
    visual_beats: [
      {
        id: "beat_1_1",
        scene_id: "1",
        order: 1,
        narration_text: "First beat original narration",
        visual_description: "Wide shot of caldera",
        image_prompt: "Original prompt 1",
        shot_type: "wide",
        camera_angle: "high_angle",
        focal_point: "crater rim",
        visual_intent: "environmental_context",
        visual_technique: "cinematic_illustration",
        duration_seconds: 6.0,
      },
      {
        id: "beat_1_2",
        scene_id: "1",
        order: 2,
        narration_text: "Second beat that must remain untouched",
        visual_description: "Untouched sibling visual",
        image_prompt: "Untouched sibling prompt",
        shot_type: "medium",
        camera_angle: "eye_level",
        focal_point: "magma vent",
        visual_intent: "action_event",
        visual_technique: "physical_close_up",
        duration_seconds: 6.0,
      },
    ],
  };

  // User edits beat_1_1
  const updatedScenes = updateBeatInScene([originalScene], 1, "beat_1_1", {
    narration_text: "Edited first beat narration",
    visual_description: "Edited wide shot of active caldera bubbling",
    image_prompt: "Edited prompt for beat 1",
    shot_type: "extreme_wide",
    camera_angle: "aerial_drone",
    focal_point: "central caldera",
    visual_intent: "establishing",
    visual_technique: "cinematic_illustration",
  });

  assert.equal(updatedScenes.length, 1);
  const updatedScene = updatedScenes[0];

  // 1. Shared scene context remains completely untouched
  assert.equal(updatedScene.narration, "Shared narrative context that must not be altered by beat editing.");
  assert.equal(updatedScene.environment, "Volcanic caldera");
  assert.deepEqual(updatedScene.entity_bindings, { primary_element: "lava fountain" });
  assert.equal(updatedScene.est_seconds, 12.0);

  // 2. Target beat is updated cleanly
  assert.ok(updatedScene.visual_beats);
  const updatedBeat1 = updatedScene.visual_beats[0];
  assert.equal(updatedBeat1.id, "beat_1_1");
  assert.equal(updatedBeat1.order, 1);
  assert.equal(updatedBeat1.narration_text, "Edited first beat narration");
  assert.equal(updatedBeat1.visual_description, "Edited wide shot of active caldera bubbling");
  assert.equal(updatedBeat1.image_prompt, "Edited prompt for beat 1");
  assert.equal(updatedBeat1.shot_type, "extreme_wide");
  assert.equal(updatedBeat1.camera_angle, "aerial_drone");
  assert.equal(updatedBeat1.focal_point, "central caldera");
  assert.equal(updatedBeat1.visual_intent, "establishing");
  assert.equal(updatedBeat1.visual_technique, "cinematic_illustration");

  // 3. Sibling beat beat_1_2 is strictly preserved
  const siblingBeat = updatedScene.visual_beats[1];
  assert.equal(siblingBeat.id, "beat_1_2");
  assert.equal(siblingBeat.order, 2);
  assert.equal(siblingBeat.narration_text, "Second beat that must remain untouched");
  assert.equal(siblingBeat.visual_description, "Untouched sibling visual");
  assert.equal(siblingBeat.image_prompt, "Untouched sibling prompt");
  assert.equal(siblingBeat.shot_type, "medium");
  assert.equal(siblingBeat.visual_intent, "action_event");
  assert.equal(siblingBeat.visual_technique, "physical_close_up");
});

test("Phase 1E: 6. Missing or invalid visual beats handling and no fake beat synthesis", () => {
  // Parsing defensively drops scenes with invalid narration or duration
  const invalidOutput = {
    storyboard: {
      visual_style: "test",
      scenes: [
        {
          index: 1,
          narration: null, // Invalid narration
          est_seconds: 5.0,
          visual_beats: [{ id: "b1", order: 1, narration_text: "text" }],
        },
      ],
    },
  };
  assert.equal(parseAndValidateStoryboard(invalidOutput), null);

  // When scene does not have visual_beats, parser does NOT synthesize fake beats
  const legacyScene = {
    index: 1,
    narration: "A scene without visual beats",
    image_prompt: "A scene-level prompt",
    shot_type: "wide",
    est_seconds: 4.0,
    visual_intent: "establishing",
  };
  const parsedLegacy = parseAndValidateStoryboard({ storyboard: { visual_style: "style", scenes: [legacyScene] } });
  assert.ok(parsedLegacy);
  assert.equal(parsedLegacy.scenes[0].visual_beats, undefined, "Must not synthesize fake visual beats");

  // Malformed beat items inside visual_beats are safely filtered
  const rawBeatsWithCorruptedEntries = [
    null,
    "corrupted_string",
    12345,
    {
      id: "valid_beat_1",
      order: 1,
      narration_text: "Valid beat text",
      visual_intent: "establishing",
    },
    [],
  ];
  const parsedBeats = parseVisualBeats(rawBeatsWithCorruptedEntries);
  assert.ok(parsedBeats);
  assert.equal(parsedBeats.length, 1);
  assert.equal(parsedBeats[0].id, "valid_beat_1");
});

test("Phase 1E: 7. Variable beat counts and longer storyboards up to resource limits", () => {
  const scenesCount = 10;
  const scenes: StoryboardScene[] = [];
  let totalBeatCounter = 0;

  for (let s = 1; s <= scenesCount; s++) {
    // Variable beats per scene (from 1 to 4 beats per scene)
    const beatsInThisScene = (s % 4) + 1;
    const visual_beats: VisualBeat[] = [];

    for (let b = 1; b <= beatsInThisScene; b++) {
      totalBeatCounter++;
      visual_beats.push({
        id: `beat_${s}_${b}`,
        scene_id: String(s),
        order: b,
        narration_text: `Scene ${s} beat ${b} narration`,
        visual_intent: ALLOWED_VISUAL_INTENTS[totalBeatCounter % ALLOWED_VISUAL_INTENTS.length],
        visual_technique: ALLOWED_VISUAL_TECHNIQUES[totalBeatCounter % ALLOWED_VISUAL_TECHNIQUES.length],
        visual_description: `Visual description for scene ${s} beat ${b}`,
        image_prompt: `High-fidelity prompt for scene ${s} beat ${b}`,
        shot_type: "cinematic_medium",
        start_time: (totalBeatCounter - 1) * 3.0,
        end_time: totalBeatCounter * 3.0,
        duration_seconds: 3.0,
        image_strategy: b === 1 ? "new_image" : "reuse_scene_image",
        source_image_id: b > 1 ? `beat_${s}_1` : null,
      });
    }

    scenes.push({
      index: s,
      narration: `Scene ${s} full narrative text`,
      est_seconds: beatsInThisScene * 3.0,
      visual_intent: "environmental_context",
      environment: `Environment ${s}`,
      visual_beats,
    });
  }

  const payload = {
    storyboard: {
      visual_style: "Epic cinematic narrative",
      style_source: "channel",
      total_seconds: totalBeatCounter * 3.0,
      total_visual_beats: totalBeatCounter,
      scenes,
    },
  };

  const parsed = parseAndValidateStoryboard(payload);
  assert.ok(parsed);
  assert.equal(parsed.scenes.length, 10);
  assert.equal(parsed.total_visual_beats, totalBeatCounter);
  assert.equal(parsed.total_seconds, totalBeatCounter * 3.0);

  // Verify variable beat counts across all scenes
  for (let s = 1; s <= 10; s++) {
    const expectedBeats = (s % 4) + 1;
    assert.equal(parsed.scenes[s - 1].visual_beats?.length, expectedBeats);
  }

  // Verify resolveStoryboardBeatImages handles the entire sequence
  const imageSources = resolveStoryboardBeatImages(parsed.scenes);
  assert.equal(imageSources.size, totalBeatCounter);
});

test("Phase 1E: 8. Verification of strict TypeScript canonical visual intents and techniques", () => {
  // All 8 canonical visual intents
  assert.equal(ALLOWED_VISUAL_INTENTS.length, 8);
  assert.ok(isValidVisualIntent("establishing"));
  assert.ok(isValidVisualIntent("action_event"));
  assert.ok(isValidVisualIntent("environmental_context"));
  assert.ok(isValidVisualIntent("mechanism_explanation"));
  assert.ok(isValidVisualIntent("human_experience"));
  assert.ok(isValidVisualIntent("detail_focus"));
  assert.ok(isValidVisualIntent("abstract_visualization"));
  assert.ok(isValidVisualIntent("narrative_resolution"));
  assert.equal(isValidVisualIntent("character_moment"), false, "character_moment must be rejected");

  // All 5 canonical visual techniques
  assert.equal(ALLOWED_VISUAL_TECHNIQUES.length, 5);
  assert.ok(isValidVisualTechnique("cinematic_illustration"));
  assert.ok(isValidVisualTechnique("physical_close_up"));
  assert.ok(isValidVisualTechnique("in_scene_cue"));
  assert.ok(isValidVisualTechnique("cutaway"));
  assert.ok(isValidVisualTechnique("diagram"));
  assert.equal(isValidVisualTechnique("unrestricted_text"), false);
});

test("Phase 1E: 9. Exact beat image retrieval endpoint in api.ts", async () => {
  assert.equal(typeof api.videos.getBeatImageBlob, "function");

  const originalFetch = globalThis.fetch;
  let requestedUrl = "";
  let signalReceived = false;

  const controller = new AbortController();

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestedUrl = String(input);
    if (init?.signal === controller.signal) {
      signalReceived = true;
    }
    return new Response(new Blob(["beat-image-data"], { type: "image/png" }), {
      status: 200,
      headers: { "Content-Type": "image/png" },
    });
  }) as typeof fetch;

  try {
    const blob = await api.videos.getBeatImageBlob("vid_abc", "beat_2_3", controller.signal);
    assert.ok(blob);
    assert.equal(requestedUrl, "/api/videos/vid_abc/images/beats/beat_2_3");
    assert.equal(signalReceived, true, "Signal must be forwarded to fetch");

    // URL encoding for special characters in beat_id
    await api.videos.getBeatImageBlob("vid_abc", "beat 2/test#1");
    assert.equal(requestedUrl, `/api/videos/vid_abc/images/beats/${encodeURIComponent("beat 2/test#1")}`);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Phase 1E: 10. AuthenticatedImage uses exact beat query key and strictly avoids scene fallback", () => {
  const componentPath = path.resolve(process.cwd(), "src/components/AuthenticatedImage.tsx");
  assert.ok(fs.existsSync(componentPath));
  const code = fs.readFileSync(componentPath, "utf-8");

  // Query key uses beat-image when beatId is provided
  assert.match(code, /"beat-image",\s*videoId,\s*cleanBeatId/);
  // Uses getBeatImageBlob
  assert.match(code, /api\.videos\.getBeatImageBlob\(videoId,\s*cleanBeatId!/);
  // Separate queries or conditional execution: sceneQuery is only enabled when !hasBeatId
  assert.match(code, /!hasBeatId\s*&&\s*hasSceneIndex/);
});

function makeImageItem(partial: Partial<ImageItem> & { index: number; prompt: string }): ImageItem {
  return {
    prompt_hash: "mock_hash",
    reused: false,
    model: "mock-model",
    size: "1024x1792",
    quality: "standard",
    latency_seconds: 1.0,
    status: "ok",
    ...partial,
  };
}

test("Phase 1E: 11. Multiple beats sharing one scene index resolve to distinct images", () => {
  const scene: StoryboardScene = {
    index: 1,
    narration: "Scene with multiple distinct shots",
    est_seconds: 6.0,
    visual_intent: "establishing",
    visual_beats: [
      {
        id: "beat_1_1",
        scene_id: "1",
        order: 1,
        narration_text: "Shot 1",
        visual_intent: "establishing",
        visual_description: "Establishing ocean view",
        image_strategy: "new_image",
      },
      {
        id: "beat_1_2",
        scene_id: "1",
        order: 2,
        narration_text: "Shot 2",
        visual_intent: "detail_focus",
        visual_description: "Close-up of wave crest",
        image_strategy: "new_image",
      },
    ],
  };

  const imageItems: ImageItem[] = [
    makeImageItem({
      index: 1,
      id: "beat_1_1",
      beat_id: "beat_1_1",
      order: 1,
      file: "scene_1_beat_1.png",
      status: "ok",
      prompt: "Prompt 1",
    }),
    makeImageItem({
      index: 1,
      id: "beat_1_2",
      beat_id: "beat_1_2",
      order: 2,
      file: "scene_1_beat_2.png",
      status: "ok",
      prompt: "Prompt 2",
    }),
  ];

  const resolvedBeat1 = resolveBeatImageSource({
    beat: scene.visual_beats![0],
    sceneIndex: 1,
    imageItems,
  });

  const resolvedBeat2 = resolveBeatImageSource({
    beat: scene.visual_beats![1],
    sceneIndex: 1,
    imageItems,
  });

  assert.equal(resolvedBeat1.isAvailable, true);
  assert.equal(resolvedBeat1.resolvedBeatId, "beat_1_1");
  assert.equal(resolvedBeat1.file, "scene_1_beat_1.png");

  assert.equal(resolvedBeat2.isAvailable, true);
  assert.equal(resolvedBeat2.resolvedBeatId, "beat_1_2");
  assert.equal(resolvedBeat2.file, "scene_1_beat_2.png");

  // Ensure multiple beats within same scene display their own distinct images!
  assert.notEqual(resolvedBeat1.resolvedBeatId, resolvedBeat2.resolvedBeatId);
  assert.notEqual(resolvedBeat1.file, resolvedBeat2.file);
});

test("Phase 1E: 12. Explicit source_image_id reuse through the canonical contract", () => {
  const beatReuse: VisualBeat = {
    id: "beat_3_2",
    scene_id: "3",
    order: 2,
    narration_text: "Reusing the anchor shot",
    visual_intent: "establishing",
    visual_description: "Same view as opening",
    image_strategy: "reuse_scene_image",
    source_image_id: "beat_1_1",
  };

  const imageItems: ImageItem[] = [
    makeImageItem({
      index: 1,
      id: "beat_1_1",
      beat_id: "beat_1_1",
      order: 1,
      file: "scene_1_beat_1.png",
      status: "ok",
      prompt: "Original anchor prompt",
    }),
  ];

  const resolved = resolveBeatImageSource({
    beat: beatReuse,
    sceneIndex: 3,
    imageItems,
  });

  assert.equal(resolved.isAvailable, true);
  assert.equal(resolved.status, "previous_image");
  assert.equal(resolved.resolvedBeatId, "beat_1_1");
  assert.equal(resolved.file, "scene_1_beat_1.png");
  assert.equal(resolved.isReused, true);
  assert.equal(resolved.sourceImageId, "beat_1_1");
});

test("Phase 1E: 13. Missing or failed beat image returns unavailable without sibling fallback", () => {
  const scene: StoryboardScene = {
    index: 2,
    narration: "Two beats, second failed",
    est_seconds: 8.0,
    visual_intent: "action_event",
    visual_beats: [
      {
        id: "beat_2_1",
        scene_id: "2",
        order: 1,
        narration_text: "First beat generated ok",
        visual_intent: "action_event",
        visual_description: "Action starts",
      },
      {
        id: "beat_2_2",
        scene_id: "2",
        order: 2,
        narration_text: "Second beat failed",
        visual_intent: "action_event",
        visual_description: "Action peaks",
      },
    ],
  };

  const imageItems: ImageItem[] = [
    makeImageItem({
      index: 2,
      id: "beat_2_1",
      beat_id: "beat_2_1",
      order: 1,
      file: "scene_2_beat_1.png",
      status: "ok",
      prompt: "Beat 1 prompt",
    }),
    makeImageItem({
      index: 2,
      id: "beat_2_2",
      beat_id: "beat_2_2",
      order: 2,
      file: null,
      status: "failed",
      prompt: "Beat 2 prompt",
    }),
  ];

  const resolvedFailed = resolveBeatImageSource({
    beat: scene.visual_beats![1],
    sceneIndex: 2,
    imageItems,
  });

  assert.equal(resolvedFailed.isAvailable, false);
  assert.equal(resolvedFailed.status, "unavailable");
  // MUST NOT fall back to beat_2_1's image or scene anchor!
  assert.equal(resolvedFailed.file, undefined);
  assert.notEqual(resolvedFailed.resolvedBeatId, "beat_2_1");

  // Also test when beat has no item at all in imageItems
  const ungeneratedBeat: VisualBeat = {
    id: "beat_2_3",
    scene_id: "2",
    order: 3,
    narration_text: "Not yet generated",
    visual_intent: "action_event",
    visual_description: "Aftermath",
  };

  const resolvedMissing = resolveBeatImageSource({
    beat: ungeneratedBeat,
    sceneIndex: 2,
    imageItems,
  });

  assert.equal(resolvedMissing.isAvailable, false);
  assert.equal(resolvedMissing.status, "unavailable");
  assert.equal(resolvedMissing.file, undefined);
});

test("Phase 1E: 14. Authoritative narration protection in Storyboard editing", () => {
  const initialScenes: StoryboardScene[] = [
    {
      index: 1,
      narration: "Authoritative script narration text.",
      est_seconds: 5.0,
      visual_intent: "establishing",
      visual_beats: [
        {
          id: "beat_1_1",
          scene_id: "1",
          order: 1,
          narration_text: "Authoritative script narration text.",
          visual_intent: "establishing",
          visual_description: "Original description",
          image_prompt: "Original prompt",
        },
      ],
    },
  ];

  // Visual beat edits update visual fields while preserving exact narration
  const updatedScenes = updateBeatInScene(initialScenes, 1, "beat_1_1", {
    visual_description: "New visual description",
    image_prompt: "New visual prompt",
    camera_angle: "low_angle",
    visual_intent: "action_event",
    visual_technique: "cinematic_illustration",
  });

  assert.equal(updatedScenes[0].visual_beats![0].visual_description, "New visual description");
  assert.equal(updatedScenes[0].visual_beats![0].image_prompt, "New visual prompt");
  assert.equal(updatedScenes[0].visual_beats![0].camera_angle, "low_angle");
  assert.equal(updatedScenes[0].visual_beats![0].visual_intent, "action_event");
  assert.equal(updatedScenes[0].visual_beats![0].visual_technique, "cinematic_illustration");

  // Authoritative narration is preserved verbatim
  assert.equal(
    updatedScenes[0].visual_beats![0].narration_text,
    "Authoritative script narration text."
  );
  assert.equal(updatedScenes[0].narration, "Authoritative script narration text.");

  // Inspect VisualBeatCard.tsx: confirm narration textarea editing control is removed
  const beatCardPath = path.resolve(process.cwd(), "src/components/VisualBeatCard.tsx");
  const beatCardCode = fs.readFileSync(beatCardPath, "utf-8");
  assert.doesNotMatch(beatCardCode, /setEditNarration/);
  assert.match(beatCardCode, /Narration Fragment \(Read-only\)/);

  // Inspect StoryboardOutputView.tsx: confirm Edit Narration button is removed
  const sbViewPath = path.resolve(process.cwd(), "src/components/StoryboardOutputView.tsx");
  const sbViewCode = fs.readFileSync(sbViewPath, "utf-8");
  assert.doesNotMatch(sbViewCode, /✎ Edit Narration/);
  assert.doesNotMatch(sbViewCode, /handleSaveSceneNarration/);
});

test("Phase 1E: 15. Strict invalid Storyboard handling without silent filtering or beat synthesis", () => {
  // Case A: Missing visual_beats array
  const missingBeatsPayload = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "A scene missing visual_beats array.",
          est_seconds: 5.0,
          visual_intent: "establishing",
        },
      ],
    },
  };
  const parsedMissing = parseAndValidateStoryboard(missingBeatsPayload);
  assert.ok(parsedMissing);
  assert.equal(parsedMissing.isValid, false);
  assert.ok(parsedMissing.validationErrors && parsedMissing.validationErrors.length > 0);
  assert.match(parsedMissing.validationErrors[0], /Scene 1: Missing visual_beats array/);

  // Case B: Empty visual_beats array
  const emptyBeatsPayload = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "A scene with empty visual_beats.",
          est_seconds: 5.0,
          visual_intent: "establishing",
          visual_beats: [],
        },
      ],
    },
  };
  const parsedEmpty = parseAndValidateStoryboard(emptyBeatsPayload);
  assert.ok(parsedEmpty);
  assert.equal(parsedEmpty.isValid, false);
  assert.match(parsedEmpty.validationErrors![0], /visual_beats array is empty/);

  // Case C: Malformed beat (missing id)
  const malformedBeatPayload = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 2,
          narration: "A scene with a beat missing an id.",
          est_seconds: 5.0,
          visual_intent: "establishing",
          visual_beats: [
            {
              order: 1,
              visual_description: "Valid description",
              // Missing id!
            },
          ],
        },
      ],
    },
  };
  const parsedMalformed = parseAndValidateStoryboard(malformedBeatPayload);
  assert.ok(parsedMalformed);
  assert.equal(parsedMalformed.isValid, false);
  assert.match(parsedMalformed.validationErrors![0], /missing or empty beat id/i);

  // Case D: Valid storyboard has isValid: true and empty validationErrors
  const validPayload = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "Completely valid scene narration.",
          est_seconds: 5.0,
          visual_intent: "establishing",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "A clear visual description",
              visual_intent: "establishing",
              motion: {
                movement: "push_in",
                intensity: "subtle",
              },
            },
          ],
        },
      ],
    },
  };
  const parsedValid = parseAndValidateStoryboard(validPayload);
  assert.ok(parsedValid);
  assert.equal(parsedValid.isValid, true);
  assert.equal(parsedValid.validationErrors?.length, 0);
});

test("Phase 1E: 16. UI prevents invalid Storyboard approval or downstream execution", () => {
  const pagePath = path.resolve(process.cwd(), "src/app/videos/[id]/page.tsx");
  const pageCode = fs.readFileSync(pagePath, "utf-8");

  // page.tsx must check parseAndValidateStoryboard and disable approval/next buttons
  assert.match(pageCode, /isStoryboardInvalid/);
  assert.match(pageCode, /isBlockedByInvalidStoryboard/);
  assert.match(pageCode, /disabled=\{[^}]*isBlockedByInvalidStoryboard/);
});

test("Phase 1E: 17. Token telemetry distinguishes cumulative and last-attempt output tokens", () => {
  const meta: StoryboardMeta = {
    input_tokens: 1200,
    output_tokens: 4500, // cumulative across 3 attempts
    last_attempt_output_tokens: 1500, // final winning attempt
    reasoning_tokens: 600,
    attempts: 3,
    provider: "google",
    model: "gemini-2.5-flash",
  };

  const payload = {
    storyboard: {
      visual_style: "Cinematic",
      scenes: [
        {
          index: 1,
          narration: "Narration text",
          est_seconds: 4.0,
          visual_intent: "establishing",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "Valid description",
              visual_intent: "establishing",
            },
          ],
        },
      ],
    },
    meta,
  };

  const parsed = parseAndValidateStoryboard(payload);
  assert.ok(parsed);
  assert.equal(parsed.meta?.output_tokens, 4500);
  assert.equal(parsed.meta?.last_attempt_output_tokens, 1500);
  assert.equal(parsed.meta?.attempts, 3);

  // Inspect StoryboardOutputView.tsx for distinct display of cumulative and last-attempt output tokens
  const sbViewPath = path.resolve(process.cwd(), "src/components/StoryboardOutputView.tsx");
  const sbViewCode = fs.readFileSync(sbViewPath, "utf-8");
  assert.match(sbViewCode, /Cumulative Tokens/);
  assert.match(sbViewCode, /Last Attempt Output Tokens/);
  assert.match(sbViewCode, /meta\.last_attempt_output_tokens/);
});

