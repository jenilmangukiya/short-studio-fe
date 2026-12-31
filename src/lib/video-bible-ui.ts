import type { AudioDirection, EnvironmentEntity } from "./types";

/** First sentence of a long AI description, for quick reading. */
export function firstSentence(text: string | null | undefined): string {
  const clean = (text ?? "").trim();
  const match = clean.match(/^[\s\S]*?[.;!?](?=\s|$)/);
  return (match ? match[0] : clean).replace(/;$/, ".").trim();
}

/** One plain line describing the planned music. */
export function getMusicSummary(audio: AudioDirection): string {
  if (!audio.use_background_music) return "No background music";
  const cue = audio.music_cues[0];
  if (!cue) return "Background music on";
  const moods = cue.moods.slice(0, 3).join(", ");
  const summary = moods ? `${moods} music` : firstSentence(cue.description) || "Background music on";
  return summary.charAt(0).toUpperCase() + summary.slice(1);
}

export function getEnvironmentIcon(environment: EnvironmentEntity): string {
  switch (environment.environment_type) {
    case "interior":
      return "🏠";
    case "atmospheric":
      return "☁️";
    case "macro_surface":
      return "🔍";
    case "conceptual_void":
      return "💡";
    default:
      return "🏞️";
  }
}
