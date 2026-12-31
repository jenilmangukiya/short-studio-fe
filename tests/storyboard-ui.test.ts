import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getSoundNote, getSoundSummary, getSoundTiming, getStoryboardSummary } from "../src/lib/storyboard-ui.ts";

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
  assert.match(source, /open=\{hasSoundProblem\}/);
  assert.match(source, /hasSoundProblem\s*\?\s*"Needs attention"/);
});

test("getSoundTiming says when a sound plays without internal ids", () => {
  const scenes = [{ index: 3, visual_beats: [{ id: "beat_x" }] }] as Parameters<typeof getSoundTiming>[1];
  assert.equal(getSoundTiming({ kind: "entire_video" }, scenes), "Whole video");
  assert.equal(getSoundTiming({ kind: "narrative_section", scene_index: 2, end_scene_index: 4 }, scenes), "Scenes 2 to 4");
  assert.equal(getSoundTiming({ kind: "beat_start", beat_id: "beat_x" }, scenes), "Scene 3");
  assert.equal(getSoundTiming({ kind: "beat_start", beat_id: "missing" }, scenes), "One moment");
  assert.equal(getSoundTiming({ kind: "narration_phrase", narration_phrase: "it erupted" }, scenes), "When you hear “it erupted”");
});

test("getSoundNote only speaks up when a sound will not simply play", () => {
  const playing = { playback: { behavior: "single_event" } } as unknown as Parameters<typeof getSoundNote>[0];
  const silence = { playback: { behavior: "silence" } } as unknown as Parameters<typeof getSoundNote>[0];
  assert.equal(getSoundNote(playing, { status: "resolved" }), null);
  assert.equal(getSoundNote(playing), "Sound not chosen yet");
  assert.equal(getSoundNote(playing, { status: "unresolved_no_match" as never }), "No matching sound found, so it will be skipped");
  assert.equal(getSoundNote(silence, { status: "omitted_silence" }), "A quiet moment on purpose");
});
