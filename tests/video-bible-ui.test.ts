import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstSentence, getMusicSummary } from "../src/lib/video-bible-ui.ts";
import { parseAudioDirection } from "../src/lib/audio.ts";
import { getPipelineStepLabel } from "../src/lib/types.ts";

test("video_bible is labelled Characters & World without changing its stored name", () => {
  assert.equal(getPipelineStepLabel("video_bible"), "Characters & World");
});

test("firstSentence shortens long descriptions and handles missing text", () => {
  assert.equal(firstSentence("Tall man, grey beard. Wears a worn coat."), "Tall man, grey beard.");
  assert.equal(firstSentence("Lit at 2.5 stops; soft fill"), "Lit at 2.5 stops.");
  assert.equal(firstSentence("No full stop"), "No full stop");
  assert.equal(firstSentence(undefined), "");
});

test("getMusicSummary gives one plain line", () => {
  const cue = { section: "entire_video", description: "Low drone.", moods: ["soft", "tense"], energy: "low" };
  assert.equal(getMusicSummary(parseAudioDirection({ use_background_music: true, music_cues: [cue] })), "Soft, tense music");
  assert.equal(getMusicSummary(parseAudioDirection({ use_background_music: true, music_cues: [] })), "Background music on");
  assert.equal(getMusicSummary(parseAudioDirection({ use_background_music: false, music_cues: [] })), "No background music");
});

test("the overview is read-only and keeps long details closed", () => {
  const source = readFileSync(new URL("../src/components/VideoBibleOutputView.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /<textarea|<input|<details[^>]*\sopen/);
  assert.match(source, /<TechnicalDetails/);
});
