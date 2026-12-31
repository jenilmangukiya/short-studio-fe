import type { AudioOutcomeDisplay } from "./audio";

export interface RenderSoundNote {
  text: string;
  needsAttention: boolean;
}

/** One plain sentence about the sound in the finished video. */
export function getRenderSoundNote(
  outcome: Pick<
    AudioOutcomeDisplay,
    "code" | "severity" | "isMixingFailure" | "missingRequestedSoundtrack"
  > | null
): RenderSoundNote | null {
  if (!outcome) return null;
  if (outcome.code === "partial_audio_resolution") {
    return { text: "Some of the planned sounds could not be added.", needsAttention: true };
  }
  if (outcome.isMixingFailure || outcome.missingRequestedSoundtrack) {
    return {
      text: "The planned music and sounds could not be added, so this video only has the voice.",
      needsAttention: true,
    };
  }
  return outcome.severity === "success"
    ? { text: "With music and sounds", needsAttention: false }
    : { text: "Voice only", needsAttention: false };
}
