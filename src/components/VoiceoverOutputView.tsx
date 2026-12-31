"use client";

import { useState } from "react";
import type { StepStatus, StoryboardScene, VoiceoverItem, VoiceoverMeta } from "@/lib/types";
import { formatClock, getVoiceoverSummary } from "@/lib/voiceover-ui";
import { NarrationAudioPlayer, type NarrationSeekRequest } from "./AuthenticatedAudio";
import { CollapsibleJson } from "./CollapsibleJson";

interface VoiceoverOutputViewProps {
  videoId: string;
  output: unknown;
  isMock?: boolean;
  isStale?: boolean;
  isRunning?: boolean;
  stepStatus?: StepStatus | string;
  finishedAt?: string | null;
  storyboardScenes?: StoryboardScene[];
}

interface ValidatedVoiceoverOutput {
  continuous: boolean;
  audio_file: string | null;
  narration_script: string;
  audio_hash: string;
  items: VoiceoverItem[];
  complete: boolean;
  total_duration_seconds: number;
  warnings: string[];
  meta?: VoiceoverMeta;
  mock?: boolean;
  error?: string | null;
}

/**
 * Defensively parses and validates the output from the continuous voiceover step.
 * Supports wrapped { voiceover: { continuous: true, audio_file, items, ... } }
 * as well as top-level fields.
 */
function parseAndValidateVoiceover(output: unknown): ValidatedVoiceoverOutput | null {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return null;
  }

  const o = output as Record<string, unknown>;

  let rawItems: unknown[] | null = null;
  let complete = false;
  let total_duration_seconds = 0;
  let audio_file: string | null = null;
  let narration_script = "";
  let audio_hash = "";
  let continuous = true;
  let error: string | null = typeof o.error === "string" ? o.error : null;

  if (o.voiceover && typeof o.voiceover === "object" && !Array.isArray(o.voiceover)) {
    const voObj = o.voiceover as Record<string, unknown>;
    if (Array.isArray(voObj.items)) {
      rawItems = voObj.items;
    }
    complete = Boolean(voObj.complete);
    if (typeof voObj.continuous === "boolean") {
      continuous = voObj.continuous;
    }
    if (
      typeof voObj.total_duration_seconds === "number" &&
      Number.isFinite(voObj.total_duration_seconds)
    ) {
      total_duration_seconds = voObj.total_duration_seconds;
    }
    if (typeof voObj.audio_file === "string" && voObj.audio_file.trim()) {
      audio_file = voObj.audio_file.trim();
    }
    if (typeof voObj.narration_script === "string") {
      narration_script = voObj.narration_script;
    }
    if (typeof voObj.audio_hash === "string") {
      audio_hash = voObj.audio_hash;
    }
    if (!error && typeof voObj.error === "string") {
      error = voObj.error;
    }
  } else if (Array.isArray(o.voiceover)) {
    rawItems = o.voiceover;
  } else if (Array.isArray(o.items)) {
    rawItems = o.items;
  }

  if (typeof o.duration_seconds === "number" && Number.isFinite(o.duration_seconds)) {
    total_duration_seconds = o.duration_seconds;
  }
  if (!audio_file && typeof o.audio_file === "string" && o.audio_file.trim()) {
    audio_file = o.audio_file.trim();
  }
  if (!audio_file && typeof o.file === "string" && o.file.trim()) {
    audio_file = o.file.trim();
  }
  if (!narration_script && typeof o.narration_script === "string") {
    narration_script = o.narration_script;
  }
  if (!audio_hash && typeof o.audio_hash === "string") {
    audio_hash = o.audio_hash;
  }

  const meta =
    o.meta && typeof o.meta === "object" && !Array.isArray(o.meta)
      ? (o.meta as VoiceoverMeta)
      : undefined;

  if (!audio_file && typeof meta?.audio_file === "string" && meta.audio_file.trim()) {
    audio_file = meta.audio_file.trim();
  }
  if (!audio_hash && typeof meta?.audio_hash === "string") {
    audio_hash = meta.audio_hash;
  }

  if (!rawItems) {
    return null;
  }

  const validItems: VoiceoverItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const it = raw as Record<string, unknown>;

    let idx = i + 1;
    if (typeof it.index === "number" && Number.isFinite(it.index)) {
      idx = it.index;
    } else if (typeof it.index === "string" && !isNaN(Number(it.index))) {
      idx = Number(it.index);
    }

    const narration = typeof it.narration === "string" ? it.narration : "";
    const start_time =
      typeof it.start_time === "number" && Number.isFinite(it.start_time)
        ? it.start_time
        : undefined;
    const end_time =
      typeof it.end_time === "number" && Number.isFinite(it.end_time)
        ? it.end_time
        : undefined;
    const duration_seconds =
      typeof it.duration_seconds === "number" && Number.isFinite(it.duration_seconds)
        ? it.duration_seconds
        : start_time !== undefined && end_time !== undefined && end_time > start_time
        ? Number((end_time - start_time).toFixed(3))
        : 0;
    const timing_type = typeof it.timing_type === "string" ? it.timing_type : "estimated";
    const latency_seconds =
      typeof it.latency_seconds === "number" && Number.isFinite(it.latency_seconds)
        ? it.latency_seconds
        : 0;
    const status = typeof it.status === "string" ? it.status : "ok";
    const reused = Boolean(it.reused);
    const itemHash = typeof it.audio_hash === "string" ? it.audio_hash : audio_hash;
    const itemError = typeof it.error === "string" ? it.error : null;

    validItems.push({
      index: idx,
      narration,
      start_time,
      end_time,
      duration_seconds,
      timing_type,
      latency_seconds,
      status,
      reused,
      audio_hash: itemHash,
      error: itemError,
    });
  }

  const warnings = Array.isArray(o.warnings)
    ? o.warnings.filter((w): w is string => typeof w === "string")
    : [];

  const mock = Boolean(o.mock || meta?.mock);

  return {
    continuous,
    audio_file,
    narration_script,
    audio_hash,
    items: validItems,
    complete,
    total_duration_seconds,
    warnings,
    meta,
    mock,
    error,
  };
}

export function VoiceoverOutputView({
  videoId,
  output,
  isMock,
  isStale = false,
  isRunning = false,
  stepStatus,
  finishedAt,
  storyboardScenes = [],
}: VoiceoverOutputViewProps) {
  const parsed = parseAndValidateVoiceover(output);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [seekRequest, setSeekRequest] = useState<NarrationSeekRequest | null>(null);

  if (!parsed || (parsed.items.length === 0 && !parsed.audio_file && !isRunning)) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">No voiceover yet.</p>
        <CollapsibleJson data={output} mock={isMock} defaultOpen={false} label="Technical details" />
      </div>
    );
  }

  const items = parsed.items;
  const scenesCount = Math.max(items.length, storyboardScenes.length);

  // Merge storyboard scenes with voiceover timing metadata purely
  interface DisplaySceneItem {
    index: number;
    narration: string;
    start_time: number;
    end_time: number;
    duration_seconds: number;
    timing_type: string;
    status: string;
  }

  const displayScenes = Array.from({ length: scenesCount }, (_, i) => i + 1).reduce<
    DisplaySceneItem[]
  >((acc, sceneIndex) => {
    const prevEnd = acc.length > 0 ? acc[acc.length - 1].end_time : 0;
    const voItem = items.find((it) => it.index === sceneIndex);
    const sbScene = storyboardScenes.find((s) => s.index === sceneIndex);
    const dur = voItem?.duration_seconds || sbScene?.est_seconds || 0;
    const startTime =
      typeof voItem?.start_time === "number" ? voItem.start_time : prevEnd;
    const endTime =
      typeof voItem?.end_time === "number" ? voItem.end_time : startTime + dur;

    acc.push({
      index: sceneIndex,
      narration: voItem?.narration || sbScene?.narration || `Scene ${sceneIndex}`,
      start_time: startTime,
      end_time: endTime,
      duration_seconds: dur,
      timing_type: voItem?.timing_type || "estimated",
      status: voItem?.status || (isRunning ? "pending" : "ok"),
    });
    return acc;
  }, []);

  const okItems = items.filter((it) => it.status === "ok");
  const totalDuration =
    parsed.total_duration_seconds ||
    okItems.reduce((acc, it) => acc + (it.duration_seconds || 0), 0);

  const hasAudioFile =
    Boolean(parsed.audio_file) &&
    parsed.complete &&
    stepStatus !== "pending" &&
    stepStatus !== "failed";

  const isReused =
    Boolean(parsed.meta?.scenes_reused && parsed.meta.scenes_reused > 0) ||
    (okItems.length > 0 && okItems.every((it) => it.reused));

  const failedCount = items.filter((it) => it.status === "failed").length;
  const summary = getVoiceoverSummary(parsed.meta?.voice, isRunning ? 0 : totalDuration, parsed.meta?.speed);
  const versionKey = `${finishedAt || "v0"}:${parsed.total_duration_seconds}`;

  const handleJumpToScene = (startTime: number, endTime: number) => {
    if (!hasAudioFile || isRunning || isStale) return;
    setSeekRequest((prev) => ({
      time: startTime,
      endTime,
      autoPlay: true,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">🎙️ Your voiceover</h3>
          {(summary || parsed.mock) && (
            <p className="mt-0.5 text-sm text-slate-600">
              {[summary, parsed.mock && "Test audio"].filter(Boolean).join(" • ")}
            </p>
          )}
        </div>

        <NarrationAudioPlayer
          videoId={videoId}
          audioHash={parsed.audio_hash}
          versionKey={versionKey}
          durationSeconds={totalDuration}
          hasAudioFile={hasAudioFile}
          isRunning={isRunning}
          isStale={isStale}
          seekRequest={seekRequest}
          onTimeUpdate={(time, playing) => {
            setPlaybackTime(time);
            setIsAudioPlaying(playing);
          }}
          onEnded={() => {
            setPlaybackTime(0);
            setIsAudioPlaying(false);
          }}
        />
      </div>

      {failedCount > 0 && !isRunning && !isStale && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          The voice could not be made for {failedCount} {failedCount === 1 ? "scene" : "scenes"}. Use Rerun Step to try again.
        </p>
      )}

      {parsed.warnings.length > 0 && (
        <details className="rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
          <summary className="cursor-pointer px-4 py-2.5 font-semibold">
            ⚠️ {parsed.warnings.length} {parsed.warnings.length === 1 ? "warning" : "warnings"}
          </summary>
          <ul className="list-disc list-inside space-y-1 px-4 pb-3">
            {parsed.warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </details>
      )}

      {displayScenes.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <h3 className="px-4 pt-4 pb-2 text-sm font-bold text-slate-900">What the voice says</h3>
          <ul className="divide-y divide-slate-100" data-testid="voiceover-scenes">
            {displayScenes.map((scene) => {
              const isActive =
                isAudioPlaying && playbackTime >= scene.start_time && playbackTime < scene.end_time;
              const canPlay = hasAudioFile && !isRunning && !isStale && scene.duration_seconds > 0;

              return (
                <li
                  key={scene.index}
                  className={`flex items-center gap-3 px-4 py-3 transition ${isActive ? "bg-indigo-50" : ""}`}
                >
                  {canPlay && (
                    <button
                      type="button"
                      onClick={() => handleJumpToScene(scene.start_time, scene.end_time)}
                      aria-label={`Play scene ${scene.index}`}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs transition cursor-pointer ${
                        isActive
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-indigo-100 hover:text-indigo-700"
                      }`}
                    >
                      ▶
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500">
                      Scene {scene.index}
                      {scene.status === "failed" && <span className="font-semibold text-red-700"> • Failed</span>}
                    </p>
                    <p className={`text-sm leading-relaxed ${isActive ? "font-medium text-indigo-950" : "text-slate-800"}`}>
                      {scene.narration}
                    </p>
                  </div>
                  {canPlay && (
                    <span className="shrink-0 text-xs text-slate-400">{formatClock(scene.start_time)}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!isRunning && (
        <details className="rounded-xl border border-slate-200 bg-white" data-testid="voiceover-technical-details">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">Technical details</summary>
          <div className="space-y-4 border-t border-slate-100 p-4 text-[11px]">
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                ["Provider and model", [parsed.meta?.provider, parsed.meta?.model].filter(Boolean).join(" : ") || "N/A"],
                ["Voice ID", parsed.meta?.voice || "N/A"],
                ["Speed", parsed.meta?.speed ? `${parsed.meta.speed}x` : "N/A"],
                ["Audio", isReused ? "Reused saved recording" : "Newly made"],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-slate-400">{name}</dt>
                  <dd className="font-medium text-slate-800">{value}</dd>
                </div>
              ))}
            </dl>
            <ul className="space-y-1 font-mono text-slate-600">
              {displayScenes.map((scene) => (
                <li key={scene.index}>
                  Scene {scene.index}: {scene.start_time.toFixed(1)}s to {scene.end_time.toFixed(1)}s (
                  {scene.timing_type === "aligned" ? "matched to audio" : "estimated"})
                </li>
              ))}
            </ul>
            <CollapsibleJson data={output} mock={isMock} label="Raw Output" />
          </div>
        </details>
      )}
    </div>
  );
}
