import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getStepStatusLabel, getVideoLengthLabel, getVideoPageState } from "../src/lib/video-page-ui.ts";
import type { StepStatus } from "../src/lib/types.ts";

const NAMES = ["creative", "video_bible", "storyboard", "images", "voiceover", "render", "subtitles"];

/** Steps with the given statuses; the rest are pending. */
function state(statuses: StepStatus[], flags: { sound?: boolean; blocked?: boolean } = {}) {
  return getVideoPageState({
    steps: NAMES.map((name, i) => ({ name, position: i + 1, status: statuses[i] ?? "pending" })),
    isSoundPlanOutdated: Boolean(flags.sound),
    isStoryboardBlocked: Boolean(flags.blocked),
  });
}

test("the page shows one thing to do for each state of the video", () => {
  const empty = getVideoPageState({ steps: [], isSoundPlanOutdated: false, isStoryboardBlocked: false });
  assert.equal(empty.kind, "not_started");
  assert.equal(empty.button, "Create my video");

  const working = state(["done", "done", "done", "running"]);
  assert.equal(working.title, "Making your images...");
  assert.equal(working.button, null);

  const check = state(["done", "done", "done", "awaiting_approval"]);
  assert.deepEqual([check.kind, check.title, check.button], ["check", "Check your images", "Approve & Next →"]);

  const next = state(["done", "done", "done", "done"]);
  assert.deepEqual([next.kind, next.title, next.button], ["next", "Next: Voiceover", "Make the voice"]);

  assert.equal(state(["done", "failed"]).button, "Try again");
  assert.equal(state(["done", "stale", "stale"]).button, "Create characters and world again");

  const done = NAMES.map(() => "done" as const);
  assert.deepEqual([state(done).kind, state(done).button], ["ready", null]);
  assert.equal(state([...done.slice(0, 6), "awaiting_approval"]).button, "Approve and finish");
});

test("a storyboard problem sends the user to the Storyboard step", () => {
  const done = NAMES.map(() => "done" as const);
  assert.equal(state(done, { sound: true, blocked: true }).kind, "sound_outdated");
  const broken = state(["done", "done", "done"], { blocked: true });
  assert.deepEqual([broken.kind, broken.stepName], ["storyboard_broken", "storyboard"]);
  assert.equal(state(["done", "done", "running"], { blocked: true }).kind, "working");
});

test("the length line uses the best known number", () => {
  assert.equal(getVideoLengthLabel({ actualSeconds: 41.6, estimatedSeconds: 50, requestedSeconds: 60 }), "42 seconds");
  assert.equal(getVideoLengthLabel({ actualSeconds: null, estimatedSeconds: 50, requestedSeconds: 60 }), "About 50 seconds");
  assert.equal(
    getVideoLengthLabel({ actualSeconds: null, estimatedSeconds: null, requestedSeconds: null }),
    "Length depends on the story"
  );
  assert.equal(getStepStatusLabel("awaiting_approval"), "Check this");
});

test("one click starts the video, and finishing everything asks first and approves the waiting step", () => {
  const page = readFileSync(new URL("../src/app/videos/[id]/page.tsx", import.meta.url), "utf8");
  assert.match(page, /await api\.videos\.start\(videoId\);\s*await api\.videos\.next\(videoId\);/);
  assert.match(
    page,
    /if \(approveStepName\) await api\.videos\.approveStep\(videoId, approveStepName, false\);\s*await api\.videos\.runAll\(videoId\);/
  );
  assert.match(page, /isConfirmingFinishAll \?/);
  assert.match(page, /isExplainedAbove=/);
});

test("the video page and step panel show no internal codes", () => {
  for (const path of ["../src/app/videos/[id]/page.tsx", "../src/components/StepDetailPanel.tsx"]) {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.doesNotMatch(source, /Pipeline not|\(audio_direction_stale\)|Execution Failure|Step Outdated/);
  }
});
