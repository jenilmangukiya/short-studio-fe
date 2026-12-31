import type { AudioIntention } from "./types";

function count(total: number, one: string, many: string): string {
  return `${total} ${total === 1 ? one : many}`;
}

/** One plain line describing the planned sound, e.g. "Music, 1 background sound, 3 sound effects". */
export function getSoundSummary(intentions: Pick<AudioIntention, "asset_type">[]): string {
  const total = (type: AudioIntention["asset_type"]) =>
    intentions.filter((intention) => intention.asset_type === type).length;
  const parts: string[] = [];
  if (total("music") > 0) parts.push("Music");
  if (total("ambience") > 0) parts.push(count(total("ambience"), "background sound", "background sounds"));
  if (total("sfx") > 0) parts.push(count(total("sfx"), "sound effect", "sound effects"));
  return parts.length > 0 ? parts.join(", ") : "Voice only";
}

export function getStoryboardSummary(sceneCount: number, pictureCount: number, seconds: number): string {
  return [
    count(sceneCount, "scene", "scenes"),
    count(pictureCount, "shot", "shots"),
    `about ${Math.round(seconds)} seconds`,
  ].join(" • ");
}
