"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { audioPreviewController } from "@/lib/audio-preview";

interface AudioPreviewPlayerProps {
  assetId: string;
  assetName?: string;
  durationSeconds?: number;
  availableOnDisk?: boolean;
  compact?: boolean;
  label?: string;
}

const SERVER_SNAPSHOT = {
  activeAssetId: null,
  status: "idle" as const,
  objectUrl: null,
  currentTime: 0,
  duration: 0,
  error: null,
};

function formatTime(sec: number): string {
  const safe = Number.isFinite(sec) ? Math.max(0, sec) : 0;
  return `${safe.toFixed(1)}s`;
}

export function AudioPreviewPlayer({
  assetId,
  assetName,
  durationSeconds = 0,
  availableOnDisk = true,
  compact = false,
  label = "Original source recording",
}: AudioPreviewPlayerProps) {
  const cleanId = assetId.trim();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const snapshot = useSyncExternalStore(
    audioPreviewController.subscribe,
    audioPreviewController.getSnapshot,
    () => SERVER_SNAPSHOT
  );

  const isActive = snapshot.activeAssetId === cleanId;
  const isLoading = isActive && snapshot.status === "loading";
  const isPlaying = isActive && snapshot.status === "playing";
  const isError = isActive && snapshot.status === "error";
  const effectiveDuration =
    isActive && snapshot.duration > 0 ? snapshot.duration : durationSeconds;

  // Synchronize HTML5 <audio> play/pause state with controller snapshot
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !isActive || !snapshot.objectUrl) return;

    if (snapshot.status === "playing") {
      const p = el.play();
      if (p !== undefined) {
        p.catch(() => {
          audioPreviewController.markPlaybackError(
            "Browser blocked audio playback or format is unsupported."
          );
        });
      }
    } else if (snapshot.status === "paused") {
      el.pause();
    }
  }, [isActive, snapshot.status, snapshot.objectUrl]);

  // Stop active playback and release blob URL if this component unmounts while active
  useEffect(() => {
    return () => {
      if (audioPreviewController.getSnapshot().activeAssetId === cleanId) {
        audioPreviewController.stop();
      }
    };
  }, [cleanId]);

  const handleToggle = () => {
    if (!availableOnDisk) return;
    void audioPreviewController.requestPlay(cleanId, durationSeconds);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const t = parseFloat(e.target.value);
    audioPreviewController.seek(t);
    if (audioRef.current) {
      audioRef.current.currentTime = t;
    }
  };

  if (!availableOnDisk) {
    return (
      <div
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] text-slate-500"
        data-testid={`preview-unavailable-${cleanId}`}
      >
        <span>🔇</span>
        <span>Audio file unavailable on disk</span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg border border-slate-200 bg-white ${
        compact ? "p-2 space-y-1.5" : "p-2.5 space-y-1.5"
      }`}
      data-testid={`audio-preview-player-${cleanId}`}
    >
      {isActive && snapshot.objectUrl && (
        <audio
          ref={audioRef}
          src={snapshot.objectUrl}
          preload="metadata"
          onLoadedMetadata={() => {
            if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
              audioPreviewController.syncMediaTime(
                audioRef.current.currentTime,
                audioRef.current.duration
              );
            }
          }}
          onTimeUpdate={() => {
            if (audioRef.current) {
              audioPreviewController.syncMediaTime(
                audioRef.current.currentTime,
                audioRef.current.duration
              );
            }
          }}
          onEnded={() => audioPreviewController.markEnded()}
          onError={() =>
            audioPreviewController.markPlaybackError(
              "Audio recording could not be decoded for preview."
            )
          }
        />
      )}

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleToggle}
          disabled={isLoading}
          aria-label={
            isPlaying
              ? `Pause preview of ${assetName || cleanId}`
              : `Preview original recording ${assetName || cleanId}`
          }
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-60 ${
            isPlaying
              ? "bg-amber-600 hover:bg-amber-700"
              : "bg-indigo-600 hover:bg-indigo-700"
          }`}
          data-testid={`preview-toggle-${cleanId}`}
        >
          {isLoading ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : isPlaying ? (
            <span>❚❚</span>
          ) : (
            <span className="ml-0.5">▶</span>
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="text-slate-500 font-medium truncate">
              {isLoading ? "Loading authenticated preview..." : label}
            </span>
            <span className="font-mono text-slate-600 shrink-0">
              {isActive ? `${formatTime(snapshot.currentTime)} / ` : ""}
              {formatTime(effectiveDuration)}
            </span>
          </div>

          {isActive && snapshot.objectUrl && (
            <input
              type="range"
              min={0}
              max={effectiveDuration > 0 ? effectiveDuration : 1}
              step={0.05}
              value={Math.min(
                snapshot.currentTime,
                effectiveDuration > 0 ? effectiveDuration : 1
              )}
              onChange={handleSeek}
              aria-label={`Seek preview of ${assetName || cleanId}`}
              className="w-full h-1.5 mt-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
              data-testid={`preview-seek-${cleanId}`}
            />
          )}
        </div>
      </div>

      {isError && snapshot.error && (
        <div
          className="flex items-center justify-between gap-2 text-[10px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1"
          data-testid={`preview-error-${cleanId}`}
        >
          <span className="truncate">{snapshot.error}</span>
          <button
            type="button"
            onClick={handleToggle}
            className="font-semibold underline shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
