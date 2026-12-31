import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { formatClock, getVoiceName, getVoiceoverSummary } from "../src/lib/voiceover-ui.ts";

const read = (path: string) => readFileSync(new URL(`../src/components/${path}`, import.meta.url), "utf8");

test("voice ids become names", () => {
  assert.equal(getVoiceName("am_adam"), "Adam");
  assert.equal(getVoiceName("narrator"), "Narrator");
  assert.equal(getVoiceName(undefined), null);
});

test("times read like a clock", () => {
  assert.equal(formatClock(75.9), "1:15");
  assert.equal(formatClock(4), "0:04");
  assert.equal(formatClock(Number.NaN), "0:00");
});

test("voiceover summary leaves out unknown and normal values", () => {
  assert.equal(getVoiceoverSummary("am_adam", 47.2, 1), "Adam’s voice • 0:47 long");
  assert.equal(getVoiceoverSummary("af_heart", 60, 1.1), "Heart’s voice • 1:00 long • 1.1x speed");
  assert.equal(getVoiceoverSummary(null, 0), "");
});

test("voiceover hides technical data, and voiceover and render do not offer instructions they ignore", () => {
  assert.match(read("VoiceoverOutputView.tsx"), /<details[^>]*data-testid="voiceover-technical-details"/);
  assert.match(read("RerunModal.tsx"), /noInstructionsNote = \{\s*voiceover:[\s\S]*render:/);
  assert.match(read("RerunModal.tsx"), /onConfirm\(noInstructionsNote \? undefined/);
});
