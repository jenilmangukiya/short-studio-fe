import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALL_PIPELINE_STEP_NAMES,
  PIPELINE_STEP_NAMES,
  type CreativePackageOutput,
  type StepOut,
} from "../src/lib/types.ts";
import {
  buildCreativePackageEdit,
  getCreativeDurationSummary,
  getCreativePackage,
  getCreativeParts,
  getNarrationFromSteps,
} from "../src/lib/creative-ui.ts";

function makeStep(name: string, status: string, output: unknown): StepOut {
  return {
    name,
    position: 0,
    status,
    output,
    user_prompt: null,
    error: null,
    started_at: null,
    finished_at: null,
  } as StepOut;
}

function makePackage(): CreativePackageOutput {
  return {
    script: {
      title: "The Blank Letter",
      hook: "Every letter from tomorrow arrived with one warning.",
      narration: "Every letter from tomorrow arrived with one warning. Then one arrived blank.",
      claims_to_verify: [],
    },
    creative_direction: {
      format_archetype: "mystery_investigation",
      storytelling_angle: "A blank letter forces a choice.",
      central_thesis: "The missing message changes what the town believes.",
      tone: "curious",
      protagonist_config: { human_presence: "single", archetype_summary: "A resident who receives a blank letter." },
      creative_constraints: ["Keep the guidance aligned with the story."],
      recommended_duration_seconds: 68,
      resolved_target_duration: 68,
      duration_rationale: "Resolved from narration.",
    },
    warnings: [],
    meta: {
      generation_id: "synthetic-test-only",
      provider: "mock",
      model: "synthetic",
      duration_mode: "auto",
      estimated_duration_seconds: 67.6,
      resolved_duration_seconds: 68,
    },
  };
}

test("new videos use seven canonical stages while legacy step names remain readable", () => {
  assert.deepEqual(PIPELINE_STEP_NAMES, [
    "creative",
    "video_bible",
    "storyboard",
    "images",
    "voiceover",
    "render",
    "subtitles",
  ]);
  assert.equal(ALL_PIPELINE_STEP_NAMES.includes("script"), true);
  assert.equal(ALL_PIPELINE_STEP_NAMES.includes("creative_direction"), true);
});

test("unified review reads the complete package and prepares package-aware edits", () => {
  const creativePackage = makePackage();
  const steps = [makeStep("creative", "awaiting_approval", creativePackage)];
  const parts = getCreativeParts(steps);

  assert.equal(parts.package?.script.title, "The Blank Letter");
  assert.equal(parts.creativeDirection?.format_archetype, "mystery_investigation");
  assert.equal(getNarrationFromSteps(steps), creativePackage.script.narration);
  assert.equal(getCreativePackage(creativePackage)?.meta?.generation_id, "synthetic-test-only");

  const edit = buildCreativePackageEdit(creativePackage, {
    narration: "Every letter from tomorrow arrived with one warning. Then the next letter was blank.",
  });
  assert.match(edit.script.narration ?? "", /the next letter was blank/);
  assert.deepEqual(edit.script.claims_to_verify, []);
  assert.deepEqual(edit.creative_direction, creativePackage.creative_direction);
});

test("duration summary uses package metadata, preserves manual precedence, and withholds stale values", () => {
  const creativePackage = makePackage();
  const steps = [
    makeStep("creative", "awaiting_approval", creativePackage),
    makeStep("storyboard", "done", { storyboard: { total_seconds: 74 } }),
  ];

  const automatic = getCreativeDurationSummary(steps, "auto", null);
  assert.equal(automatic.resolvedTarget, 68);
  assert.equal(automatic.estimatedNarration, 67.6);

  const manual = getCreativeDurationSummary(steps, "manual", 115);
  assert.equal(manual.resolvedTarget, 115);
  assert.equal(manual.estimatedNarration, 67.6);

  const stale = getCreativeDurationSummary(
    [makeStep("creative", "stale", creativePackage)],
    "auto",
    null
  );
  assert.equal(stale.resolvedTarget, null);
  assert.equal(stale.estimatedNarration, null);
});

test("legacy videos remain readable without enabling independent creative mutations", () => {
  const narration = "The old ship was found drifting with its crew gone.";
  const steps = [
    makeStep("creative_direction", "done", {
      creative_direction: {
        format_archetype: "mystery_investigation",
        storytelling_angle: "A ship appears abandoned.",
        central_thesis: "The evidence leaves an open question.",
        tone: "curious",
        protagonist_config: { human_presence: "contextual" },
        resolved_target_duration: 90,
      },
    }),
    makeStep("script", "done", {
      script: { title: "The Empty Ship", hook: "The ship was still moving.", narration },
      meta: { estimated_duration_seconds: 84.5 },
    }),
  ];
  const parts = getCreativeParts(steps);
  const duration = getCreativeDurationSummary(steps, "auto", null);

  assert.equal(parts.package, null);
  assert.equal(parts.script?.narration, narration);
  assert.equal(parts.creativeDirection?.resolved_target_duration, 90);
  assert.equal(getNarrationFromSteps(steps), narration);
  assert.equal(duration.resolvedTarget, 90);
  assert.equal(duration.estimatedNarration, 84.5);
});

test("creative revision snapshots retain narration and matching direction in one package", () => {
  const snapshot = makePackage();
  const restored = getCreativePackage(snapshot);
  assert.equal(restored?.script.narration, snapshot.script.narration);
  assert.deepEqual(restored?.creative_direction, snapshot.creative_direction);
});

test("unified review lifecycle uses the creative package endpoints and package-aware editing", () => {
  const pageSource = readFileSync(new URL("../src/app/videos/[id]/page.tsx", import.meta.url), "utf8");
  const detailSource = readFileSync(new URL("../src/components/StepDetailPanel.tsx", import.meta.url), "utf8");
  const historySource = readFileSync(new URL("../src/components/StepHistoryModal.tsx", import.meta.url), "utf8");

  assert.match(pageSource, /api\.videos\.rerunStep\(videoId, stepName, prompt\)/);
  assert.match(pageSource, /if \(stepName === "creative"\) await api\.videos\.next\(videoId\)/);
  assert.match(pageSource, /api\.videos\.approveStep\(videoId, stepName, autoAdvance\)/);
  assert.match(pageSource, /api\.videos\.rollbackStep\(videoId, stepName, version\)/);
  assert.match(detailSource, /onSavePackage/);
  assert.match(detailSource, /updatedPackage as unknown as Record<string, unknown>/);
  assert.match(historySource, /Restore the complete Creative package/);
  assert.match(historySource, /getCreativePackage\(rev\.output\)/);
  assert.match(historySource, /matching creative guidance together/);
});

test("legacy Creative Direction and Script remain readable and block independent mutations", () => {
  const detailSource = readFileSync(new URL("../src/components/StepDetailPanel.tsx", import.meta.url), "utf8");
  const historySource = readFileSync(new URL("../src/components/StepHistoryModal.tsx", import.meta.url), "utf8");
  const playerSource = readFileSync(new URL("../src/components/VideoPlayer.tsx", import.meta.url), "utf8");

  assert.match(detailSource, /<ScriptOutputView output=\{step\.output\} \/>/);
  assert.match(detailSource, /isAnyRunning \|\| isPending \|\| isBlockedByImages \|\| isLegacyCreative/);
  assert.match(detailSource, /allowRollback=\{!isLegacyCreative\}/);
  assert.match(historySource, /legacy pair cannot be rolled back independently/);
  assert.match(playerSource, /s\.name\.toLowerCase\(\) === "creative"/);
  assert.match(playerSource, /s\.name\.toLowerCase\(\) === "script"/);
});
