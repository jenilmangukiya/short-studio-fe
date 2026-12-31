import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getImageLabel, getImageLabelsByIds, getImageProgress } from "../src/lib/images-ui.ts";

const items = [
  { index: 1, beat_id: "b1", order: 1 },
  { index: 2, beat_id: "b2", order: 1 },
  { index: 2, beat_id: "b3", order: 2 },
];

test("image labels use scene names, never beat ids", () => {
  assert.equal(getImageLabel(items[0], items), "Scene 1");
  assert.equal(getImageLabel(items[2], items), "Scene 2, image 2 of 2");
  assert.deepEqual(getImageLabelsByIds(["b1", "b3", "unknown"], items), ["Scene 1", "Scene 2, image 2 of 2"]);
});

test("image progress counts images, not scenes, and leaves out failures", () => {
  const scenes = [
    { index: 1, visual_beats: [{}, {}] },
    { index: 2, visual_beats: [{}, {}] },
  ] as unknown as Parameters<typeof getImageProgress>[1];
  assert.deepEqual(getImageProgress([{ status: "ok" }, { status: "ok" }, { status: "failed" }], scenes), { ready: 2, total: 4, percent: 50 });
  assert.deepEqual(getImageProgress([]), { ready: 0, total: 0, percent: 0 });
});

test("technical image data stays available but closed by default", () => {
  const view = readFileSync(new URL("../src/components/ImagesOutputView.tsx", import.meta.url), "utf8");
  const modal = readFileSync(new URL("../src/components/ImagePreviewModal.tsx", import.meta.url), "utf8");
  assert.match(view, /<details[^>]*data-testid="images-technical-details"/);
  assert.doesNotMatch(view, /Prompt SHA256|Restore revision/);
  assert.match(modal, /<details[^>]*data-testid="image-technical-details"/);
  assert.match(modal, /Copy prompt/);
});
