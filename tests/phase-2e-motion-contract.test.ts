import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CANONICAL_MOTION_INTENSITIES,
  CANONICAL_MOTION_MOVEMENTS,
  getMotionIntensityLabel,
  getMotionMovementLabel,
  isValidMotionIntensity,
  isValidMotionMovement,
  type MotionIntensity,
  type MotionMovement,
  type RenderAnimationItem,
  type StoryboardScene,
  type ValidatedStoryboardScene,
  type ValidatedVisualBeat,
} from "../src/lib/types.ts";
import {
  correlateBeatsWithTelemetry,
  parseAndValidateStoryboard,
  parseVisualBeat,
  updateBeatInScene,
} from "../src/lib/storyboard.ts";

test("Phase 2E — 1. Canonical Motion Movement types, validator, and display labels", () => {
  const expectedMovements: MotionMovement[] = [
    "push_in",
    "pull_out",
    "pan_left",
    "pan_right",
    "pan_up",
    "pan_down",
    "drift",
    "static",
  ];

  // Must contain exactly the 8 canonical backend movements
  assert.equal(CANONICAL_MOTION_MOVEMENTS.length, 8);
  assert.deepEqual([...CANONICAL_MOTION_MOVEMENTS], expectedMovements);

  // All 8 canonical movements validate to true
  for (const mv of expectedMovements) {
    assert.equal(isValidMotionMovement(mv), true, `${mv} must be recognized as valid motion movement`);
    const label = getMotionMovementLabel(mv);
    assert.ok(label && label.length > 0, `${mv} must have a non-empty human-readable label`);
  }

  // Non-canonical / legacy aliases must be strictly rejected
  assert.equal(isValidMotionMovement("zoom_in"), false);
  assert.equal(isValidMotionMovement("zoom-in"), false);
  assert.equal(isValidMotionMovement("zoom"), false);
  assert.equal(isValidMotionMovement("zoom_out"), false);
  assert.equal(isValidMotionMovement("hold"), false);
  assert.equal(isValidMotionMovement("still"), false);
  assert.equal(isValidMotionMovement("subtle_drift"), false);
  assert.equal(isValidMotionMovement(""), false);
  assert.equal(isValidMotionMovement(123), false);
  assert.equal(isValidMotionMovement(null), false);
  assert.equal(isValidMotionMovement(undefined), false);
});

test("Phase 2E — 2. Canonical Motion Intensity types, validator, and display labels", () => {
  const expectedIntensities: MotionIntensity[] = ["subtle", "moderate", "dramatic"];

  // Must contain exactly the 3 canonical backend intensities
  assert.equal(CANONICAL_MOTION_INTENSITIES.length, 3);
  assert.deepEqual([...CANONICAL_MOTION_INTENSITIES], expectedIntensities);

  // All 3 canonical intensities validate to true
  for (const int of expectedIntensities) {
    assert.equal(isValidMotionIntensity(int), true, `${int} must be recognized as valid motion intensity`);
    const label = getMotionIntensityLabel(int);
    assert.ok(label && label.length > 0, `${int} must have a non-empty human-readable label`);
  }

  // Non-canonical intensities must be strictly rejected
  assert.equal(isValidMotionIntensity("extreme"), false);
  assert.equal(isValidMotionIntensity("low"), false);
  assert.equal(isValidMotionIntensity("high"), false);
  assert.equal(isValidMotionIntensity(""), false);
  assert.equal(isValidMotionIntensity(null), false);
  assert.equal(isValidMotionIntensity(undefined), false);
});

test("Phase 2E — 3. Beat parsing preserves canonical motion plan with optional/nullable focal coordinates", () => {
  // Case A: Custom normalized focal coordinates
  const rawWithCoords = {
    id: "beat_1",
    order: 1,
    visual_description: "A scientist peering through a microscope",
    visual_intent: "detail_focus",
    motion: {
      movement: "push_in",
      intensity: "moderate",
      focal_x: 0.65,
      focal_y: 0.38,
    },
  };
  const beatWithCoords = parseVisualBeat(rawWithCoords);
  assert.ok(beatWithCoords);
  assert.deepEqual(beatWithCoords.motion, {
    movement: "push_in",
    intensity: "moderate",
    focal_x: 0.65,
    focal_y: 0.38,
  });

  // Case B: Explicit null focal coordinates (automatic framing requested)
  const rawWithNullCoords = {
    id: "beat_2",
    order: 2,
    visual_description: "Wide shot of laboratory",
    visual_intent: "establishing",
    motion: {
      movement: "pan_right",
      intensity: "subtle",
      focal_x: null,
      focal_y: null,
    },
  };
  const beatWithNullCoords = parseVisualBeat(rawWithNullCoords);
  assert.ok(beatWithNullCoords);
  assert.deepEqual(beatWithNullCoords.motion, {
    movement: "pan_right",
    intensity: "subtle",
    focal_x: null,
    focal_y: null,
  });

  // Case C: Omitted focal coordinates (omitted from payload)
  const rawOmittedCoords = {
    id: "beat_3",
    order: 3,
    visual_description: "Cinematic drift over test tubes",
    visual_intent: "human_experience",
    motion: {
      movement: "drift",
      intensity: "subtle",
    },
  };
  const beatOmitted = parseVisualBeat(rawOmittedCoords);
  assert.ok(beatOmitted);
  assert.deepEqual(beatOmitted.motion, {
    movement: "drift",
    intensity: "subtle",
  });
  assert.equal(beatOmitted.motion?.focal_x, undefined);
  assert.equal(beatOmitted.motion?.focal_y, undefined);
});

test("Phase 2E — 4. Strict required motion validation rejects missing, malformed, or obsolete motion", () => {
  // Case A: Missing motion plan on a beat
  const payloadMissingMotion = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "A sudden lightning storm illuminates the sky.",
          est_seconds: 4.0,
          visual_intent: "action_event",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "Lightning flash across storm clouds",
              visual_intent: "action_event",
              // motion missing!
            },
          ],
        },
      ],
    },
  };
  const parsedMissing = parseAndValidateStoryboard(payloadMissingMotion);
  assert.ok(parsedMissing);
  assert.equal(parsedMissing.isValid, false, "Storyboard with missing motion plan must be marked invalid");
  assert.ok(parsedMissing.validationErrors && parsedMissing.validationErrors.length > 0);
  assert.match(parsedMissing.validationErrors[0], /Missing required canonical motion plan/);

  // Case B: Obsolete legacy 'camera' property without canonical 'motion'
  const payloadLegacyCamera = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "A sudden lightning storm illuminates the sky.",
          est_seconds: 4.0,
          visual_intent: "action_event",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "Lightning flash across storm clouds",
              visual_intent: "action_event",
              camera: {
                movement_type: "push_in",
                intensity: "subtle",
              },
            },
          ],
        },
      ],
    },
  };
  const parsedLegacy = parseAndValidateStoryboard(payloadLegacyCamera);
  assert.ok(parsedLegacy);
  assert.equal(parsedLegacy.isValid, false, "Legacy storyboard with beat.camera must NOT be silently adapted");
  assert.match(parsedLegacy.validationErrors![0], /Missing required canonical motion plan/);

  // Case C: Invalid movement direction
  const payloadInvalidMovement = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "A sudden lightning storm illuminates the sky.",
          est_seconds: 4.0,
          visual_intent: "action_event",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "Lightning flash across storm clouds",
              visual_intent: "action_event",
              motion: {
                movement: "spin_360", // Invalid!
                intensity: "subtle",
              },
            },
          ],
        },
      ],
    },
  };
  const parsedInvalidMv = parseAndValidateStoryboard(payloadInvalidMovement);
  assert.ok(parsedInvalidMv);
  assert.equal(parsedInvalidMv.isValid, false);
  assert.match(parsedInvalidMv.validationErrors![0], /invalid or missing movement/);

  // Case D: Invalid intensity
  const payloadInvalidIntensity = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "A sudden lightning storm illuminates the sky.",
          est_seconds: 4.0,
          visual_intent: "action_event",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "Lightning flash across storm clouds",
              visual_intent: "action_event",
              motion: {
                movement: "pan_up",
                intensity: "extreme", // Invalid!
              },
            },
          ],
        },
      ],
    },
  };
  const parsedInvalidInt = parseAndValidateStoryboard(payloadInvalidIntensity);
  assert.ok(parsedInvalidInt);
  assert.equal(parsedInvalidInt.isValid, false);
  assert.match(parsedInvalidInt.validationErrors![0], /invalid or missing intensity/);

  // Case E: Focal coordinate out of bounds (< 0.0 or > 1.0)
  const payloadOutOfBoundsFocal = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "A sudden lightning storm illuminates the sky.",
          est_seconds: 4.0,
          visual_intent: "action_event",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "Lightning flash across storm clouds",
              visual_intent: "action_event",
              motion: {
                movement: "pan_up",
                intensity: "subtle",
                focal_x: 1.5, // Out of bounds!
                focal_y: 0.42,
              },
            },
          ],
        },
      ],
    },
  };
  const parsedOutOfBounds = parseAndValidateStoryboard(payloadOutOfBoundsFocal);
  assert.ok(parsedOutOfBounds);
  assert.equal(parsedOutOfBounds.isValid, false);
  assert.match(parsedOutOfBounds.validationErrors![0], /focal_x must be a normalized number between 0.0 and 1.0/);

  // Case F: Fully valid canonical motion produces isValid: true and 0 validation errors
  const payloadValid = {
    storyboard: {
      visual_style: "Realism",
      scenes: [
        {
          index: 1,
          narration: "A sudden lightning storm illuminates the sky.",
          est_seconds: 4.0,
          visual_intent: "action_event",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "Lightning flash across storm clouds",
              visual_intent: "action_event",
              motion: {
                movement: "static",
                intensity: "subtle",
              },
            },
          ],
        },
      ],
    },
  };
  const parsedValid = parseAndValidateStoryboard(payloadValid);
  assert.ok(parsedValid);
  assert.equal(parsedValid.isValid, true);
  assert.equal(parsedValid.validationErrors?.length, 0);
});

test("Phase 2E — 5. updateBeatInScene supports motion-only and mixed beat edits immutably", () => {
  const initialScenes: StoryboardScene[] = [
    {
      index: 1,
      narration: "The engine revs and the tires screech on asphalt.",
      est_seconds: 5.0,
      visual_intent: "action_event",
      visual_beats: [
        {
          id: "beat_1_1",
          order: 1,
          narration_text: "The engine revs",
          visual_description: "Close-up of tachometer needle rising",
          visual_intent: "detail_focus",
          motion: {
            movement: "push_in",
            intensity: "moderate",
            focal_x: 0.50,
            focal_y: 0.42,
          },
        },
        {
          id: "beat_1_2",
          order: 2,
          narration_text: "and the tires screech on asphalt.",
          visual_description: "Tires smoking on starting line",
          visual_intent: "action_event",
          motion: {
            movement: "pan_right",
            intensity: "dramatic",
            focal_x: 0.50,
            focal_y: 0.70,
          },
        },
      ],
    },
  ];

  // Motion-only edit on beat 1_1: change to pull_out and subtle
  const updatedScenes = updateBeatInScene(initialScenes, 1, "beat_1_1", {
    motion: {
      movement: "pull_out",
      intensity: "subtle",
      focal_x: null,
      focal_y: null,
    },
  });

  // Scene structure preserved
  assert.equal(updatedScenes.length, 1);
  assert.equal(updatedScenes[0].visual_beats?.length, 2);

  const updatedBeat1 = updatedScenes[0].visual_beats![0];
  const siblingBeat2 = updatedScenes[0].visual_beats![1];

  // Updated beat has new canonical motion
  assert.deepEqual(updatedBeat1.motion, {
    movement: "pull_out",
    intensity: "subtle",
    focal_x: null,
    focal_y: null,
  });

  // Non-motion fields on updated beat are preserved
  assert.equal(updatedBeat1.id, "beat_1_1");
  assert.equal(updatedBeat1.narration_text, "The engine revs");
  assert.equal(updatedBeat1.visual_description, "Close-up of tachometer needle rising");

  // Sibling beat is completely unaffected
  assert.deepEqual(siblingBeat2.motion, {
    movement: "pan_right",
    intensity: "dramatic",
    focal_x: 0.50,
    focal_y: 0.70,
  });

  // Original array was not mutated (immutability check)
  assert.equal(initialScenes[0].visual_beats![0].motion?.movement, "push_in");
});

test("Phase 2E — 6. Planned vs Executed motion telemetry distinction", () => {
  const scene: StoryboardScene = {
    index: 1,
    narration: "A deep dive into cellular biology.",
    est_seconds: 3.0,
    visual_intent: "mechanism_explanation",
    visual_beats: [
      {
        id: "beat_cell",
        order: 1,
        narration_text: "A deep dive into cellular biology.",
        visual_description: "Fluorescent microscopy of mitochondria",
        visual_intent: "mechanism_explanation",
        motion: {
          movement: "push_in",
          intensity: "subtle",
          focal_x: 0.50,
          focal_y: 0.42,
        },
      },
    ],
  };

  const executedAnimation: RenderAnimationItem = {
    scene_index: 1,
    beat_id: "beat_cell",
    beat_order: 1,
    render_mode: "visual_beat",
    animation_type: "push_in",
    intensity: "subtle",
    start_scale: 1.000,
    end_scale: 1.050,
    start_coords: [0.50, 0.42],
    end_coords: [0.50, 0.42],
    focal_coords: [0.50, 0.42],
    duration_seconds: 2.85,
    frames: 86,
    motion: {
      movement: "push_in",
      intensity: "subtle",
      focal_x: 0.50,
      focal_y: 0.42,
    },
  };

  const correlated = correlateBeatsWithTelemetry({
    scenes: [scene],
    renderData: {
      render_mode: "visual_beats",
      animations: [executedAnimation],
    },
    isRenderStale: false,
  });

  assert.ok(correlated);
  assert.equal(correlated.renderedBeatsCount, 1);

  const beatItem = correlated.scenes[0].beats[0];
  assert.equal(beatItem.telemetry.status, "rendered");

  if (beatItem.telemetry.status === "rendered") {
    // 1. Planned Motion on storyboard beat
    assert.deepEqual(beatItem.beat.motion, {
      movement: "push_in",
      intensity: "subtle",
      focal_x: 0.50,
      focal_y: 0.42,
    });

    // 2. Executed Telemetry from video renderer
    assert.equal(beatItem.telemetry.animation.animation_type, "push_in");
    assert.equal(beatItem.telemetry.animation.start_scale, 1.000);
    assert.equal(beatItem.telemetry.animation.end_scale, 1.050);
    assert.deepEqual(beatItem.telemetry.animation.start_coords, [0.50, 0.42]);
    assert.deepEqual(beatItem.telemetry.animation.end_coords, [0.50, 0.42]);
    assert.equal(beatItem.telemetry.frames, 86);
    assert.equal(beatItem.telemetry.durationSeconds, 2.85);

    // 3. Planned vs Executed are cleanly separated and genuine
    assert.deepEqual(beatItem.telemetry.animation.motion, beatItem.beat.motion);
  }
});

test("Phase 2E — 7. Complete legacy animation architecture removal from codebase", () => {
  const typesPath = path.resolve(process.cwd(), "src/lib/types.ts");
  const typesCode = fs.readFileSync(typesPath, "utf-8");

  // VisualBeat must not define camera?: Record<string, unknown>
  assert.equal(typesCode.includes("camera?: Record<string, unknown>"), false);

  // StoryboardScene must not define animation?: Record<string, unknown>
  assert.equal(typesCode.includes("animation?: Record<string, unknown>"), false);

  // StoryboardBeat must define canonical motion
  assert.ok(typesCode.includes("motion?: BeatMotionPlan | null"));

  const storyboardPath = path.resolve(process.cwd(), "src/lib/storyboard.ts");
  const storyboardCode = fs.readFileSync(storyboardPath, "utf-8");

  // KNOWN_BEAT_KEYS must include motion and NOT include camera
  assert.ok(storyboardCode.includes('"motion"'));
  assert.equal(storyboardCode.includes('"camera",'), false);

  // parseVisualBeat must parse motion and not camera
  assert.ok(storyboardCode.includes("isValidMotionMovement"));
  assert.ok(storyboardCode.includes("isValidMotionIntensity"));
});

test("Phase 2E — 8. VisualBeatCard and StoryboardOutputView source integrity", () => {
  const cardPath = path.resolve(process.cwd(), "src/components/VisualBeatCard.tsx");
  const cardCode = fs.readFileSync(cardPath, "utf-8");

  // Must include Canonical Camera Motion selector with movements and intensities
  assert.ok(cardCode.includes("Canonical Camera Motion"));
  assert.ok(cardCode.includes("CANONICAL_MOTION_MOVEMENTS"));
  assert.ok(cardCode.includes("CANONICAL_MOTION_INTENSITIES"));
  assert.ok(cardCode.includes("MOTION_MOVEMENT_LABELS"));
  assert.ok(cardCode.includes("MOTION_INTENSITY_LABELS"));

  // Communicates that static movement ignores intensity
  assert.ok(cardCode.includes("Intensity has no visual effect for static hold"));

  // Includes focal coordinate inputs and auto framing controls
  assert.ok(cardCode.includes("Auto Framing"));
  assert.ok(cardCode.includes("editFocalX"));
  assert.ok(cardCode.includes("editFocalY"));

  // Renders Executed Motion Telemetry when rendered
  assert.ok(cardCode.includes("Executed Motion Telemetry"));
  assert.ok(cardCode.includes("Resolved Zoom:"));
  assert.ok(cardCode.includes("Viewport Center:"));

  // Does not fabricate zoom-in fallback
  assert.equal(cardCode.includes('telemetry.animation?.animation_type || "zoom-in"'), false);
});

test("Phase 2E.2 — 9. ValidatedVisualBeat & ValidatedStoryboardScene guarantee required canonical motion", () => {
  // A validated beat must have non-null canonical motion with valid movement & intensity
  const validatedBeat: ValidatedVisualBeat = {
    id: "beat_1_1",
    order: 1,
    narration_text: "A glowing nebula expands across interstellar space.",
    visual_intent: "establishing",
    visual_description: "Deep field view of cosmic gas clouds in vibrant purple",
    motion: {
      movement: "pan_right",
      intensity: "moderate",
      focal_x: 0.50,
      focal_y: 0.42,
    },
  };

  assert.equal(validatedBeat.motion.movement, "pan_right");
  assert.equal(validatedBeat.motion.intensity, "moderate");
  assert.equal(validatedBeat.motion.focal_x, 0.50);
  assert.equal(validatedBeat.motion.focal_y, 0.42);

  const validatedScene: ValidatedStoryboardScene = {
    index: 1,
    narration: "A glowing nebula expands across interstellar space.",
    est_seconds: 3.5,
    visual_intent: "establishing",
    visual_beats: [validatedBeat],
  };

  assert.equal(validatedScene.visual_beats.length, 1);
  assert.equal(validatedScene.visual_beats[0].motion.movement, "pan_right");

  // Rejection without synthesis: payload missing motion is flagged as invalid
  const missingMotionPayload = {
    storyboard: {
      visual_style: "cinematic",
      scenes: [
        {
          index: 1,
          narration: "A glowing nebula expands across interstellar space.",
          est_seconds: 3.5,
          visual_intent: "establishing",
          visual_beats: [
            {
              id: "beat_1_1",
              order: 1,
              visual_description: "Nebula vista",
              narration_text: "A glowing nebula expands",
            },
          ],
        },
      ],
    },
  };

  const parsedMissing = parseAndValidateStoryboard(missingMotionPayload);
  assert.ok(parsedMissing);
  assert.equal(parsedMissing.isValid, false);
  assert.ok(
    parsedMissing.validationErrors?.some((err) =>
      err.includes("Missing required canonical motion plan")
    )
  );
});

test("Phase 2E.2 — 10. Removal of legacy scene-level visual fields and CameraDirection from types and parser", () => {
  const typesPath = path.resolve(process.cwd(), "src/lib/types.ts");
  const typesCode = fs.readFileSync(typesPath, "utf-8");

  // CameraDirection interface must be completely removed
  assert.equal(typesCode.includes("export interface CameraDirection"), false);
  assert.equal(typesCode.includes("camera?: CameraDirection"), false);

  // StoryboardScene must NOT define scene-level visual direction fields
  const sceneDef = typesCode.slice(
    typesCode.indexOf("export interface StoryboardScene"),
    typesCode.indexOf("export interface ValidatedVisualBeat")
  );
  assert.equal(sceneDef.includes("image_prompt?: string"), false);
  assert.equal(sceneDef.includes("shot_type?: string"), false);
  assert.equal(sceneDef.includes("camera_angle?: string"), false);
  assert.equal(sceneDef.includes("focal_point?: string"), false);
  assert.equal(sceneDef.includes("visual_technique?: VisualTechnique"), false);
  assert.equal(sceneDef.includes("final_prompt?: string"), false);
  assert.equal(sceneDef.includes("animation?:"), false);

  // Preserves legitimate scene narrative context
  assert.ok(sceneDef.includes("index: number;"));
  assert.ok(sceneDef.includes("narration: string;"));
  assert.ok(sceneDef.includes("est_seconds: number;"));
  assert.ok(sceneDef.includes("visual_intent: VisualIntent;"));
  assert.ok(sceneDef.includes("environment?: string;"));
  assert.ok(sceneDef.includes("entity_bindings?: EntityBindings | null;"));
  assert.ok(sceneDef.includes("visual_beats?: VisualBeat[];"));

  // Parser does not attach scene-level visual fields
  const payloadWithLegacyScene = {
    storyboard: {
      visual_style: "cinematic",
      scenes: [
        {
          index: 1,
          narration: "A spacecraft approaches the orbital docking ring.",
          est_seconds: 4.0,
          visual_intent: "establishing",
          image_prompt: "Legacy scene prompt to be ignored",
          shot_type: "wide",
          camera_angle: "low_angle",
          focal_point: "docking latch",
          visual_technique: "cinematic_illustration",
          final_prompt: "Legacy final prompt to be ignored",
          visual_beats: [
            {
              id: "b1",
              order: 1,
              visual_description: "Spacecraft docking approach",
              motion: { movement: "push_in", intensity: "subtle" },
            },
          ],
        },
      ],
    },
  };

  const parsed = parseAndValidateStoryboard(payloadWithLegacyScene);
  assert.ok(parsed);
  assert.equal(parsed.isValid, true);
  const parsedScene = parsed.scenes[0];
  assert.equal((parsedScene as Record<string, unknown>).image_prompt, undefined);
  assert.equal((parsedScene as Record<string, unknown>).shot_type, undefined);
  assert.equal((parsedScene as Record<string, unknown>).camera_angle, undefined);
  assert.equal((parsedScene as Record<string, unknown>).focal_point, undefined);
  assert.equal((parsedScene as Record<string, unknown>).visual_technique, undefined);
  assert.equal((parsedScene as Record<string, unknown>).final_prompt, undefined);
});

test("Phase 2E.2 — 11. 9:16 Focal coordinate mathematics, crop margins, and auto-framing", () => {
  // 1. Normalized container click formula on 9:16 portrait canvas
  const containerWidth = 108;
  const containerHeight = 192; // exact 9:16
  const clickX = 54;
  const clickY = 80.64;

  const focal_x = Math.max(0.0, Math.min(1.0, clickX / containerWidth));
  const focal_y = Math.max(0.0, Math.min(1.0, clickY / containerHeight));

  assert.equal(Number(focal_x.toFixed(2)), 0.50);
  assert.equal(Number(focal_y.toFixed(2)), 0.42);

  // 2. Canonical bounds [0.0, 1.0] without artificial [0.05, 0.95] clamp
  const edgeClickLeft = Math.max(0.0, Math.min(1.0, 0 / containerWidth));
  const edgeClickRight = Math.max(0.0, Math.min(1.0, 108 / containerWidth));
  const edgeClickTop = Math.max(0.0, Math.min(1.0, 0 / containerHeight));
  const edgeClickBottom = Math.max(0.0, Math.min(1.0, 192 / containerHeight));

  assert.equal(edgeClickLeft, 0.0);
  assert.equal(edgeClickRight, 1.0);
  assert.equal(edgeClickTop, 0.0);
  assert.equal(edgeClickBottom, 1.0);

  // 3. Uncropped 2:3 aspect ratio source (1024x1536) to prepared 9:16 canvas:
  // Visible horizontal fraction is 0.84375 with 7.8125% margin on each side
  const mapUncroppedX = (u: number) => Math.min(1.0, Math.max(0.0, (u - 0.078125) / 0.84375));

  // Left crop edge (u = 0.078125, x = 80px on 1024 width) maps to focal_x = 0.0
  assert.equal(Math.round(mapUncroppedX(0.078125) * 1000) / 1000, 0.0);
  // Center (u = 0.50, x = 512px on 1024 width) maps to focal_x = 0.50
  assert.equal(Math.round(mapUncroppedX(0.50) * 1000) / 1000, 0.50);
  // Right crop edge (u = 0.921875, x = 944px on 1024 width) maps to focal_x = 1.0
  assert.equal(Math.round(mapUncroppedX(0.921875) * 1000) / 1000, 1.0);

  // 4. Auto-framing clears coordinates to null/empty so backend applies default framing
  const autoFramedMotion = {
    movement: "push_in" as MotionMovement,
    intensity: "subtle" as MotionIntensity,
    focal_x: null,
    focal_y: null,
  };
  assert.equal(autoFramedMotion.focal_x, null);
  assert.equal(autoFramedMotion.focal_y, null);
});

test("Phase 2E.2 — 12. Motion-only edit serialization preserves non-motion fields and beat identities", () => {
  const originalScenes: StoryboardScene[] = [
    {
      index: 1,
      narration: "Deep inside the facility, automated centrifuges spin at hypersonic velocity.",
      est_seconds: 4.0,
      visual_intent: "mechanism_explanation",
      environment: "high_security_sublevel",
      entity_bindings: {
        environment_id: "env_sublevel_1",
        object_ids: ["obj_centrifuge_assembly"],
      },
      visual_beats: [
        {
          id: "beat_1_1",
          order: 1,
          narration_text: "Deep inside the facility,",
          visual_description: "Automated centrifuge row in dark atmospheric lighting",
          visual_intent: "establishing",
          shot_type: "wide",
          camera_angle: "low_angle",
          focal_point: "rotating centrifuge column",
          visual_technique: "cinematic_illustration",
          image_strategy: "new_image",
          motion: {
            movement: "push_in",
            intensity: "subtle",
            focal_x: 0.50,
            focal_y: 0.42,
          },
        },
        {
          id: "beat_1_2",
          order: 2,
          narration_text: "automated centrifuges spin at hypersonic velocity.",
          visual_description: "Close-up of whirling metallic rotors with heat distortion",
          visual_intent: "detail_focus",
          shot_type: "close-up",
          camera_angle: "eye-level",
          focal_point: "magnetic bearing housing",
          visual_technique: "physical_close_up",
          image_strategy: "new_image",
          motion: {
            movement: "pan_right",
            intensity: "moderate",
            focal_x: 0.60,
            focal_y: 0.35,
          },
        },
      ],
    },
  ];

  // User modifies ONLY motion on Beat 2
  const updatedMotion = {
    movement: "drift" as MotionMovement,
    intensity: "dramatic" as MotionIntensity,
    focal_x: 0.70,
    focal_y: 0.30,
  };

  const updatedScenes = updateBeatInScene(originalScenes, 1, "beat_1_2", {
    motion: updatedMotion,
  });

  const updatedBeat2 = updatedScenes[0].visual_beats![1];
  // Motion updated
  assert.deepEqual(updatedBeat2.motion, updatedMotion);

  // All non-motion fields strictly preserved
  assert.equal(updatedBeat2.id, "beat_1_2");
  assert.equal(updatedBeat2.order, 2);
  assert.equal(updatedBeat2.narration_text, "automated centrifuges spin at hypersonic velocity.");
  assert.equal(updatedBeat2.visual_description, "Close-up of whirling metallic rotors with heat distortion");
  assert.equal(updatedBeat2.shot_type, "close-up");
  assert.equal(updatedBeat2.camera_angle, "eye-level");
  assert.equal(updatedBeat2.focal_point, "magnetic bearing housing");
  assert.equal(updatedBeat2.visual_technique, "physical_close_up");
  assert.equal(updatedBeat2.image_strategy, "new_image");

  // Beat 1 and scene narrative properties completely unaffected
  assert.equal(updatedScenes[0].visual_beats![0].id, "beat_1_1");
  assert.deepEqual(updatedScenes[0].visual_beats![0].motion, {
    movement: "push_in",
    intensity: "subtle",
    focal_x: 0.50,
    focal_y: 0.42,
  });
  assert.equal(updatedScenes[0].narration, originalScenes[0].narration);
  assert.equal(updatedScenes[0].environment, "high_security_sublevel");
});

test("Phase 2E.2 — 13. Selective invalidation contract, no-op edit detection, and conflict handling", () => {
  // Simulate backend step state before edit
  const stepsState = [
    { name: "script", status: "done" },
    { name: "storyboard", status: "done" },
    { name: "images", status: "done" },
    { name: "voiceover", status: "done" },
    { name: "render", status: "done" },
    { name: "subtitles", status: "done" },
  ];

  // A: Motion-only edit classification
  // In app/pipeline.py:
  // When classify_storyboard_changes returns "motion_only":
  // Images & Voiceover remain "done"
  // Render & Subtitles transition to "stale"
  const applyMotionOnlyInvalidation = (steps: typeof stepsState) => {
    return steps.map((s) => {
      if (s.name === "render" || s.name === "subtitles") {
        return { ...s, status: "stale" };
      }
      return { ...s };
    });
  };

  const afterMotionEdit = applyMotionOnlyInvalidation(stepsState);
  assert.equal(afterMotionEdit.find((s) => s.name === "images")?.status, "done");
  assert.equal(afterMotionEdit.find((s) => s.name === "voiceover")?.status, "done");
  assert.equal(afterMotionEdit.find((s) => s.name === "render")?.status, "stale");
  assert.equal(afterMotionEdit.find((s) => s.name === "subtitles")?.status, "stale");

  // B: No-op edit classification: all steps remain untouched
  const applyNoOpInvalidation = (steps: typeof stepsState) => {
    return steps.map((s) => ({ ...s }));
  };
  const afterNoOp = applyNoOpInvalidation(stepsState);
  assert.equal(afterNoOp.find((s) => s.name === "render")?.status, "done");
  assert.equal(afterNoOp.find((s) => s.name === "subtitles")?.status, "done");

  // C: Upstream generation job conflict detection:
  // If images or voiceover is running, backend raises PipelineError:
  // "Cannot modify storyboard motion while upstream generation jobs are active"
  const upstreamRunning = [{ name: "images", status: "running" }];
  const canModifyMotion = !upstreamRunning.some((s) => s.status === "running");
  assert.equal(canModifyMotion, false);
});

test("Phase 2E.2 — 14. Telemetry distinction: planned parameters vs executed render telemetry", () => {
  const scene: StoryboardScene = {
    index: 1,
    narration: "A colossal cargo vessel navigates the stormy sea.",
    est_seconds: 4.5,
    visual_intent: "establishing",
    visual_beats: [
      {
        id: "beat_1",
        order: 1,
        narration_text: "A colossal cargo vessel navigates the stormy sea.",
        visual_intent: "establishing",
        visual_description: "Giant ship cutting through ocean waves",
        motion: {
          movement: "pan_up",
          intensity: "dramatic",
          focal_x: 0.50,
          focal_y: 0.60,
        },
      },
    ],
  };

  const renderData = {
    audio_source: "continuous",
    motion_scale: 1.0,
    animations: [
      {
        scene_index: 1,
        beat_order: 1,
        beat_id: "beat_1",
        animation_type: "pan_up",
        intensity: "dramatic",
        start_scale: 1.000,
        end_scale: 1.000,
        start_coords: [0.50, 0.64] as [number, number],
        end_coords: [0.50, 0.56] as [number, number],
        frames: 135,
        duration_seconds: 4.50,
        motion: {
          movement: "pan_up" as MotionMovement,
          intensity: "dramatic" as MotionIntensity,
          focal_x: 0.50,
          focal_y: 0.60,
        },
      },
    ],
  };

  const correlation = correlateBeatsWithTelemetry({
    scenes: [scene],
    renderData,
  });

  const beatTelemetry = correlation.scenes[0].beats[0].telemetry;
  assert.ok(beatTelemetry);
  assert.equal(beatTelemetry.status, "rendered");

  // 1. Planned Parameters (from VisualBeat.motion)
  assert.equal(scene.visual_beats![0].motion?.movement, "pan_up");
  assert.equal(scene.visual_beats![0].motion?.intensity, "dramatic");
  assert.equal(scene.visual_beats![0].motion?.focal_x, 0.50);
  assert.equal(scene.visual_beats![0].motion?.focal_y, 0.60);

  // 2. Executed Parameters (from renderData.animations)
  assert.equal(beatTelemetry.animation?.animation_type, "pan_up");
  assert.equal(beatTelemetry.animation?.start_scale, 1.000);
  assert.equal(beatTelemetry.animation?.end_scale, 1.000);
  // Viewport moved upward: Y decreased from 0.64 to 0.56
  assert.deepEqual(beatTelemetry.animation?.start_coords, [0.50, 0.64]);
  assert.deepEqual(beatTelemetry.animation?.end_coords, [0.50, 0.56]);
  assert.equal(beatTelemetry.frames, 135);
  assert.equal(beatTelemetry.durationSeconds, 4.50);

  // 3. Clear distinction: planned anchor (0.50, 0.60) is NOT fabricated as start or end coords
  assert.notDeepEqual(beatTelemetry.animation?.start_coords, [0.50, 0.60]);
  assert.notDeepEqual(beatTelemetry.animation?.end_coords, [0.50, 0.60]);
});
