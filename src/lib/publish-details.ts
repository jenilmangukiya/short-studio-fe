import type { PublishDetailsOut, StepOut } from "./types.ts";

/** Every loaded answer about one video's title, description and tags. */
export function publishDetailsKey(videoId: string): [string, string] {
  return ["publish-details", videoId];
}

/** Changes whenever the script step does, so the panel asks again whether the script is ready. */
export function getScriptVersion(steps: Pick<StepOut, "name" | "status" | "finished_at">[]): string {
  const step = steps.find(({ name }) => name === "creative" || name === "script");
  return step ? `${step.status}:${step.finished_at ?? ""}` : "";
}

/** Ask again every 2 seconds only while the AI is writing. */
export function getPublishDetailsPollInterval(data: PublishDetailsOut | undefined): number | false {
  return data?.status === "working" ? 2000 : false;
}

/** Tags in the form YouTube Studio's tag box accepts when pasted. */
export function formatTags(tags: string[]): string {
  return tags.join(", ");
}

/** The colour of a title's score. */
export function getScoreTone(score: number): string {
  if (score >= 70) return "bg-emerald-500";
  return score >= 50 ? "bg-amber-500" : "bg-rose-400";
}
