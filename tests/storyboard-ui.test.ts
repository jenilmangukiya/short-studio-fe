import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getSoundSummary, getStoryboardSummary } from "../src/lib/storyboard-ui.ts";

test("getSoundSummary describes the planned sound in plain words", () => {
  assert.equal(getSoundSummary([]), "Voice only");
  assert.equal(
    getSoundSummary([{ asset_type: "music" }, { asset_type: "ambience" }, { asset_type: "sfx" }, { asset_type: "sfx" }]),
    "Music, 1 background sound, 2 sound effects"
  );
});

test("getStoryboardSummary gives scenes, shots and length", () => {
  assert.equal(getStoryboardSummary(1, 2, 51.6), "1 scene • 2 shots • about 52 seconds");
});

test("storyboard keeps editing, sound and timeline tools behind closed sections", () => {
  const source = readFileSync(new URL("../src/components/StoryboardOutputView.tsx", import.meta.url), "utf8");
  for (const part of ["<StoryboardSceneCard", "<VisualBeatCard", "<StoryboardAudioSection", "<StoryboardTimeline"]) {
    assert.ok(source.includes(part), part);
  }
  assert.match(source, /isOpen=\{Boolean\(expandedBeats\[scene\.index\]\)\}/);
  assert.match(source, /open=\{isAudioDirectionStale \|\| \(audioValidationErrors \?\? \[\]\)\.length > 0\}/);
});
