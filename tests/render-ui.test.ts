import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getRenderSoundNote } from "../src/lib/render-ui.ts";
import { getAudioOutcomeDisplay } from "../src/lib/audio.ts";

const read = (path: string) => readFileSync(new URL(`../src/components/${path}`, import.meta.url), "utf8");
const noteFor = (outcome_code: string) =>
  getRenderSoundNote(getAudioOutcomeDisplay({ audioMix: { outcome_code } as never }));

test("render sound note is plain and flags only real problems", () => {
  assert.deepEqual(noteFor("mixed_soundtrack"), { text: "With music and sounds", needsAttention: false });
  assert.deepEqual(noteFor("intentional_narration_only"), { text: "Voice only", needsAttention: false });
  assert.deepEqual(noteFor("no_audio_plan"), { text: "Voice only", needsAttention: false });
  assert.match(noteFor("partial_audio_resolution")!.text, /Some of the planned sounds/);
  for (const code of ["unresolved_requested_audio", "timeline_or_processing_omitted", "mixing_failure_fallback"]) {
    assert.equal(noteFor(code)!.needsAttention, true);
    assert.match(noteFor(code)!.text, /only has the voice/);
  }
  assert.equal(getRenderSoundNote(null), null);
});

test("render shows the video before the closed technical details", () => {
  const source = read("RenderOutputView.tsx");
  const details = source.indexOf('data-testid="render-technical-details"');
  assert.ok(source.indexOf("<VideoPlayer") > 0 && source.indexOf("<VideoPlayer") < details);
  assert.ok(source.indexOf("<RenderAudioSummary") > details);
  assert.ok(source.indexOf("<StoryboardTimeline") > details);
});
