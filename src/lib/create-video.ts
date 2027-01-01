import { MAX_VIDEO_DURATION_SECONDS, MIN_VIDEO_DURATION_SECONDS, type VisualStyleId } from "./types.ts";

/** What is still missing before the short can be created, or null when it is ready. */
export function getCreateVideoHint({
  topic,
  styleId,
  seconds,
}: {
  topic: string;
  styleId: VisualStyleId | null;
  /** null lets the AI choose */
  seconds: number | null;
}): string | null {
  if (topic.trim().length < 3) return "Write what your video is about";
  if (!styleId) return "Pick how it should look";
  if (
    seconds !== null &&
    !(Number.isInteger(seconds) && seconds >= MIN_VIDEO_DURATION_SECONDS && seconds <= MAX_VIDEO_DURATION_SECONDS)
  ) {
    return `Choose ${MIN_VIDEO_DURATION_SECONDS} to ${MAX_VIDEO_DURATION_SECONDS} seconds`;
  }
  return null;
}

export function formatDurationChoice(seconds: number): string {
  return seconds < 60 ? `${seconds} sec` : `${seconds / 60} min`;
}
