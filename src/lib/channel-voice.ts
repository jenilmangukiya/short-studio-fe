import { api } from "./api.ts";
import type { Channel } from "./types.ts";

export const VOICE_GROUPS = [
  { label: "American English · Female", voices: ["af_alloy", "af_aoede", "af_bella", "af_heart", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky"] },
  { label: "American English · Male", voices: ["am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa"] },
  { label: "British English · Female", voices: ["bf_alice", "bf_emma", "bf_isabella", "bf_lily"] },
  { label: "British English · Male", voices: ["bm_daniel", "bm_fable", "bm_george", "bm_lewis"] },
];

export const DEFAULT_VOICE_SPEED = 1;

/** Only the fields the user changed. An empty voice means "automatic". */
export interface ChannelVoiceChanges {
  voice?: string;
  speed?: number;
}

function toSettingsObject(settings: unknown): Record<string, unknown> {
  return settings && typeof settings === "object" && !Array.isArray(settings)
    ? { ...(settings as Record<string, unknown>) }
    : {};
}

/** The channel's saved voice id, or "" when the app picks the voice. */
export function getChannelVoice(settings: unknown): string {
  const voice = toSettingsObject(settings).voice;
  return typeof voice === "string" ? voice.trim() : "";
}

/** The channel's saved speed. The backend ignores values outside 0.5-2, so they read as normal speed. */
export function getChannelVoiceSpeed(settings: unknown): number {
  const speed = Number(toSettingsObject(settings).voice_speed ?? DEFAULT_VOICE_SPEED);
  return speed >= 0.5 && speed <= 2 ? speed : DEFAULT_VOICE_SPEED;
}

/** Saves voice changes on top of the latest channel settings, keeping every other setting. */
export async function saveChannelVoice(channelId: string, changes: ChannelVoiceChanges): Promise<Channel> {
  const fresh = await api.channels.get(channelId);
  const settings = toSettingsObject(fresh.settings);

  if (changes.voice) settings.voice = changes.voice;
  else if (changes.voice === "") delete settings.voice;
  if (changes.speed !== undefined) settings.voice_speed = changes.speed;

  return api.channels.update(channelId, { settings });
}
