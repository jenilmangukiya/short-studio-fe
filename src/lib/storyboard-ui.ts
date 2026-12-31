import type { AudioIntention, AudioTimingAnchor, ResolvedAudioItem, StoryboardScene } from "./types";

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

/** When a sound plays, without beat ids or offsets. */
export function getSoundTiming(
  anchor: AudioTimingAnchor,
  scenes: Pick<StoryboardScene, "index" | "visual_beats">[]
): string {
  const scene =
    anchor.scene_index ??
    (anchor.beat_id
      ? scenes.find((item) => item.visual_beats?.some((beat) => beat.id === anchor.beat_id))?.index
      : undefined);
  const inScene = scene ? `Scene ${scene}` : "One moment";

  switch (anchor.kind) {
    case "entire_video":
      return "Whole video";
    case "narrative_section":
      return anchor.end_scene_index && anchor.end_scene_index !== scene
        ? `Scenes ${scene ?? "?"} to ${anchor.end_scene_index}`
        : inScene;
    case "narration_phrase":
      return anchor.narration_phrase ? `When you hear “${anchor.narration_phrase}”` : inScene;
    default:
      return inScene;
  }
}

/** Plain note for a sound that will not simply play, or null when all is well. */
export function getSoundNote(
  intention: Pick<AudioIntention, "playback">,
  resolved?: Pick<ResolvedAudioItem, "status">
): string | null {
  if (intention.playback.behavior === "silence" || resolved?.status === "omitted_silence") {
    return "A quiet moment on purpose";
  }
  if (!resolved) return "Sound not chosen yet";
  return resolved.status === "resolved" ? null : "No matching sound found, so it will be skipped";
}
