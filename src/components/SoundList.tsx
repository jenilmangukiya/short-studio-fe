import type {
  AudioAssetType,
  AudioIntention,
  AudioLibraryAssetOut,
  ResolvedAudioItem,
  StoryboardScene,
} from "@/lib/types";
import { AUDIO_ASSET_TYPES } from "@/lib/audio";
import { getSoundNote, getSoundTiming } from "@/lib/storyboard-ui";
import { firstSentence } from "@/lib/video-bible-ui";
import { AudioPreviewPlayer } from "./AudioPreviewPlayer";

interface SoundListProps {
  grouped: Record<AudioAssetType, Array<{ intention: AudioIntention; resolved?: ResolvedAudioItem }>>;
  scenes: StoryboardScene[];
  assetsById: Record<string, AudioLibraryAssetOut>;
  /** Chosen recordings are hidden while the sound plan is out of date. */
  isOutdated: boolean;
}

const SOUND_TYPES: Record<AudioAssetType, { icon: string; label: string }> = {
  music: { icon: "🎵", label: "Music" },
  ambience: { icon: "🌊", label: "Background sound" },
  sfx: { icon: "🔊", label: "Sound effect" },
};

/** Quick view of every planned sound: what it is, when it plays and a play button. */
export function SoundList({ grouped, scenes, assetsById, isOutdated }: SoundListProps) {
  const sounds = AUDIO_ASSET_TYPES.flatMap((type) => grouped[type].map((item) => ({ ...item, type })));

  if (sounds.length === 0) {
    return <p className="text-sm text-slate-600">No music or sounds planned. Only the voice will play.</p>;
  }

  return (
    <ul className="divide-y divide-slate-100" data-testid="sound-list">
      {sounds.map(({ intention, resolved, type }) => {
        const note = isOutdated ? null : getSoundNote(intention, resolved);
        const assetId =
          !isOutdated && resolved?.status === "resolved"
            ? resolved.selected_asset_summary?.id || resolved.selected_asset_id
            : null;
        const asset = assetId ? assetsById[assetId] : undefined;

        return (
          <li key={intention.intention_id} className="flex items-center gap-3 py-3">
            <span aria-hidden="true" className="text-xl">{SOUND_TYPES[type].icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900 line-clamp-2">
                {firstSentence(intention.description) || SOUND_TYPES[type].label}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {SOUND_TYPES[type].label} • {getSoundTiming(intention.anchor, scenes)}
              </p>
              {note && (
                <p
                  className={`mt-0.5 text-xs ${
                    resolved?.status.startsWith("unresolved") ? "text-amber-800" : "text-slate-500"
                  }`}
                >
                  {note}
                </p>
              )}
            </div>
            {assetId && (
              <div className="w-44 shrink-0">
                <AudioPreviewPlayer
                  assetId={assetId}
                  assetName={resolved?.selected_asset_summary?.name || asset?.name || intention.description}
                  durationSeconds={
                    resolved?.selected_asset_summary?.duration_seconds ??
                    asset?.duration_seconds ??
                    resolved?.selected_asset_duration_seconds ??
                    0
                  }
                  availableOnDisk={asset?.available_on_disk ?? true}
                  compact={true}
                  label="Listen"
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
