/** "am_adam" -> "Adam". Voice ids are a language and gender code plus a name. */
export function getVoiceName(voiceId?: string | null): string | null {
  const name = (voiceId ?? "").trim().replace(/^[a-z]{2}_/, "").replace(/_/g, " ");
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : null;
}

/** 75.4 -> "1:15" */
export function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/** Short line under the title, for example "Adam's voice • 0:47 long". */
export function getVoiceoverSummary(voiceId: string | null | undefined, seconds: number, speed?: number): string {
  const name = getVoiceName(voiceId);
  return [
    name && `${name}’s voice`,
    seconds > 0 && `${formatClock(seconds)} long`,
    speed && speed !== 1 && `${speed}x speed`,
  ]
    .filter(Boolean)
    .join(" • ");
}
