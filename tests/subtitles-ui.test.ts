import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getSubtitleSampleWords, getSubtitleStyleLabel } from "../src/lib/subtitles.ts";

const read = (path: string) => readFileSync(new URL(`../src/components/${path}`, import.meta.url), "utf8");

test("subtitles show the video and styles first, with text and technical data closed", () => {
  const source = read("SubtitlesOutputView.tsx");
  const player = source.indexOf("<VideoPlayer");
  const styles = source.indexOf("<SubtitleStylePicker");
  const text = source.indexOf('data-testid="subtitles-text"');
  const technical = source.indexOf('data-testid="subtitles-technical-details"');
  assert.ok(player > 0 && player < styles && styles < text && text < technical);
  assert.match(source, /<details[^>]*data-testid="subtitles-text"/);
  assert.match(source, /<details[^>]*data-testid="subtitles-technical-details"/);
});

test("rerunning subtitles does not offer instructions the step ignores", () => {
  assert.match(read("RerunModal.tsx"), /noInstructionsNote = \{[\s\S]*subtitles:/);
});

test("style samples use everyday names and the first spoken words", () => {
  assert.equal(getSubtitleStyleLabel("remotion_neon", "Remotion Neon"), "Neon");
  assert.equal(getSubtitleStyleLabel("big_story", "Big Story"), "Big Story");
  assert.equal(getSubtitleStyleLabel("new_style", "New Style"), "New Style");
  const segments = [{ text: " " }, { text: "How did one volcano" }] as unknown as Parameters<typeof getSubtitleSampleWords>[0];
  assert.deepEqual(getSubtitleSampleWords(segments), ["How", "did", "one"]);
  assert.deepEqual(getSubtitleSampleWords(undefined), []);
});
