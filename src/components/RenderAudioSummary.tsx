"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  AudioBus,
  AudioMixTelemetry,
  AudioRemuxTelemetry,
  AudioStreamMeasurements,
  RenderData,
  RenderMeta,
  ResolvedAudioPlan,
} from "@/lib/types";
import { getAudioOutcomeDisplay, getMixStatusDisplay } from "@/lib/audio";
import { isAacPeakOvershoot } from "@/lib/audio-timeline";
import { ExecutedAudioTimelineView } from "./ExecutedAudioTimelineView";

interface RenderAudioSummaryProps {
  render: RenderData;
  meta?: RenderMeta;
  isStale?: boolean;
  staleReason?: string;
  resolvedAudioPlan?: ResolvedAudioPlan | null;
  assetNamesById?: Record<string, string>;
}

const BUS_ORDER: AudioBus[] = ["narration", "music", "ambience", "sfx"];
const BUS_LABELS: Record<AudioBus, string> = {
  narration: "Narration",
  music: "Music",
  ambience: "Ambience",
  sfx: "Sound Effects",
};

function formatDb(val: number | null | undefined, unit: string): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return `${val > 0 ? "+" : ""}${val.toFixed(2)} ${unit}`;
}

function MeasurementsRow({
  label,
  meas,
}: {
  label: string;
  meas?: AudioStreamMeasurements | null;
}) {
  if (!meas) return null;
  return (
    <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
      <span className="font-semibold text-slate-700">{label}</span>
      <div className="flex flex-wrap items-center gap-3 font-mono text-slate-600">
        <span>LUFS: {formatDb(meas.integrated_lufs, "LUFS")}</span>
        <span>True Peak: {formatDb(meas.true_peak_dbtp, "dBTP")}</span>
        <span>RMS: {formatDb(meas.rms_dbfs, "dBFS")}</span>
        <span>{meas.duration_seconds.toFixed(2)}s</span>
      </div>
    </div>
  );
}

export function RenderAudioSummary({
  render,
  meta,
  isStale = false,
  staleReason,
  resolvedAudioPlan,
  assetNamesById,
}: RenderAudioSummaryProps) {
  const [diagOpen, setDiagOpen] = useState(false);

  const audioMix: AudioMixTelemetry | null | undefined =
    render.audio_mix ?? meta?.audio_mix;
  const audioRemux: AudioRemuxTelemetry | null | undefined =
    render.audio_remux ?? meta?.audio_remux;
  const executionMode =
    render.render_execution_mode ?? meta?.render_execution_mode ?? "full_render";
  const remuxFallbackReason =
    render.remux_fallback_reason ?? meta?.remux_fallback_reason;

  const timelinePlacements = audioMix?.executed_timeline?.placements;
  const planItems = resolvedAudioPlan?.items;

  const baseAssetNames = useMemo(() => {
    const map: Record<string, string> = {};
    if (planItems) {
      for (const item of planItems) {
        if (item.selected_asset_id && item.selected_asset_summary?.name) {
          map[item.selected_asset_id] = item.selected_asset_summary.name;
        }
      }
    }
    if (assetNamesById) {
      Object.assign(map, assetNamesById);
    }
    return map;
  }, [planItems, assetNamesById]);

  const missingTimelineAssetIds = useMemo(() => {
    if (!timelinePlacements || isStale) return [];
    const missing = new Set<string>();
    for (const p of timelinePlacements) {
      if (p.asset_id && !baseAssetNames[p.asset_id]) {
        missing.add(p.asset_id);
      }
    }
    return Array.from(missing).sort();
  }, [timelinePlacements, baseAssetNames, isStale]);

  const { data: hydratedBatch } = useQuery({
    queryKey: ["audio-library-timeline-batch", missingTimelineAssetIds],
    queryFn: () =>
      api.audioLibrary.listAssets({
        ids: missingTimelineAssetIds,
        limit: missingTimelineAssetIds.length,
      }),
    enabled: missingTimelineAssetIds.length > 0,
    staleTime: 60 * 1000,
  });

  const mergedAssetNames = useMemo(() => {
    if (!hydratedBatch?.items?.length) return baseAssetNames;
    const merged: Record<string, string> = { ...baseAssetNames };
    for (const asset of hydratedBatch.items) {
      merged[asset.id] = asset.name;
    }
    return merged;
  }, [baseAssetNames, hydratedBatch]);

  if (!audioMix && !audioRemux && !render.audio_source) {
    return null;
  }

  const peakStatus = isAacPeakOvershoot(audioRemux, audioMix);

  const mixDisplay = audioMix
    ? getMixStatusDisplay(audioMix.status)
    : {
        label:
          render.audio_source === "mixed_soundtrack"
            ? "Multi-Bus Soundtrack Mixed"
            : "Narration Only",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
        isFallback: false,
        isMixed: render.audio_source === "mixed_soundtrack",
      };

  const outcomeDisplay = getAudioOutcomeDisplay({
    audioMix,
    timeline: audioMix?.executed_timeline,
  });

  const encodedMeas = audioMix?.final_encoded_measurements;
  const fallbackPcmMeas = audioMix?.final_pcm_measurements;
  const displayMeas = encodedMeas ?? fallbackPcmMeas;
  const isEncodedMeas = Boolean(encodedMeas);

  const busMeasurements = audioMix?.bus_measurements ?? {};
  const allOmissions = audioMix?.omissions ?? [];
  const omissions = allOmissions.filter(
    (o) => o.reason_code !== "intentionally_silent"
  );
  const silenceOmissions = allOmissions.filter(
    (o) => o.reason_code === "intentionally_silent"
  );
  const clipGains = audioMix?.clip_gains ?? [];
  const mixWarnings = [
    ...(audioMix?.warnings ?? []),
    ...(audioRemux?.warnings ?? []),
  ];

  return (
    <div
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
      data-testid="render-audio-summary"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-3 border-b border-slate-100">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span>🎚️</span>
            <span>Render Soundtrack &amp; Remux Telemetry</span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Measured multi-bus mixing results, encoded AAC levels, and stream reuse provenance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
              outcomeDisplay?.badgeClass ?? mixDisplay.badgeClass
            }`}
            data-testid="audio-mix-status-badge"
          >
            {outcomeDisplay?.label ?? mixDisplay.label}
          </span>
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
              executionMode === "audio_only_remux"
                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                : "bg-slate-100 text-slate-700 border-slate-200"
            }`}
            data-testid="render-execution-mode-badge"
          >
            {executionMode === "audio_only_remux"
              ? "Audio-Only Lossless Remux"
              : "Full Visual Render"}
          </span>
        </div>
      </div>

      {/* AAC True Peak Safety Warning */}
      {peakStatus.exceeded && (
        <div
          className="rounded-xl bg-red-50 border border-red-300 p-3.5 text-xs text-red-950 space-y-1"
          data-testid="aac-peak-overshoot-banner"
        >
          <p className="font-bold text-red-900">
            ⚠️ Encoded AAC True Peak Exceeded Safety Ceiling (-1.0 dBTP)
          </p>
          <p className="text-red-800 text-[11px]">
            Remaining overshoot:{" "}
            <strong className="font-mono">
              {peakStatus.overshootDb !== null
                ? `+${peakStatus.overshootDb.toFixed(2)} dB`
                : "above -1.0 dBTP"}
            </strong>
            {peakStatus.encodedPeakDbtp !== null
              ? ` (decoded AAC true peak: ${peakStatus.encodedPeakDbtp.toFixed(2)} dBTP)`
              : ""}
            . Review or remix levels if limiting/clipping artifacts are audible.
          </p>
        </div>
      )}

      {/* Canonical Outcome Diagnostics Banner (Covers all 7 AudioOutcomeCode States Honestly) */}
      {outcomeDisplay && (
        <div
          className={`rounded-xl border p-3.5 text-xs space-y-1 ${outcomeDisplay.bannerClass}`}
          data-testid="audio-outcome-banner"
          data-outcome-code={outcomeDisplay.code ?? "legacy"}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">
              {outcomeDisplay.isMixingFailure
                ? "⚠️ FFmpeg Audio Mixing Failure Fallback — Completed Video Contains Narration Only"
                : outcomeDisplay.missingRequestedSoundtrack
                ? "⚠️ Requested Soundtrack Incomplete / Not Present in Rendered Video"
                : outcomeDisplay.label}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed">{outcomeDisplay.summary}</p>
          {outcomeDisplay.missingRequestedSoundtrack && !outcomeDisplay.isMixingFailure && (
            <p className="text-[11px] opacity-90">
              Note: This is a soundtrack planning/resolution/omission outcome rather than intentional silence or an FFmpeg crash. Inspect omitted/unresolved items below or update Storyboard audio intentions.
            </p>
          )}
        </div>
      )}

      {/* Explicit Fallback Warning (Never treated as mixed success) */}
      {(audioMix?.fallback_used || mixDisplay.isFallback) &&
        outcomeDisplay?.code !== "mixing_failure_fallback" && (
        <div
          className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-950 space-y-1"
          data-testid="narration-fallback-banner"
        >
          <p className="font-bold text-amber-950">
            ⚠️ Narration-Only Fallback Active — Soundtrack Was Not Mixed
          </p>
          <p className="text-amber-900">
            {audioMix?.fallback_reason ||
              "Optional audio mixing failed; the video fell back explicitly to untouched narration."}
          </p>
        </div>
      )}

      {remuxFallbackReason && executionMode !== "audio_only_remux" && (
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-[11px] text-slate-600">
          <span className="font-semibold text-slate-700">Full Render Reason:</span>{" "}
          {remuxFallbackReason}
        </div>
      )}

      {/* Intention & Placement Counts + Encoded Loudness Grid */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
          <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
              Planned Intentions
            </span>
            <span className="text-sm font-bold text-slate-800" data-testid="count-planned">
              {audioMix?.planned_count ?? 0}
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
              Resolved Intentions
            </span>
            <span className="text-sm font-bold text-indigo-700" data-testid="count-resolved">
              {audioMix?.resolved_count ??
                audioMix?.executed_timeline?.resolved_count ??
                "—"}
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
              Processed Occurrences
            </span>
            <span className="text-sm font-bold text-slate-800" data-testid="count-processed">
              {audioMix?.processed_count ?? 0}
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
              Mixed Placements
            </span>
            <span className="text-sm font-bold text-emerald-700" data-testid="count-mixed">
              {audioMix?.mixed_count ?? 0}
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
              Omitted Placements
            </span>
            <span className="text-sm font-bold text-amber-700" data-testid="count-omitted">
              {audioMix?.omitted_count ?? 0}
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
              {isEncodedMeas ? "Encoded Loudness" : "Master PCM Loudness"}
            </span>
            <span className="font-mono font-bold text-slate-800">
              {formatDb(displayMeas?.integrated_lufs, "LUFS")}
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
              {isEncodedMeas ? "Encoded True Peak" : "Master True Peak"}
            </span>
            <span
              className={`font-mono font-bold ${
                peakStatus.exceeded ? "text-red-700" : "text-slate-800"
              }`}
            >
              {formatDb(displayMeas?.true_peak_dbtp, "dBTP")}
            </span>
          </div>
        </div>
        <p className="text-[10px] text-slate-400">
          Note: Intentions (Planned / Resolved) represent creative cues, while Placements (Processed / Mixed / Omitted) reflect individual occurrences—repeated effects can yield more mixed placements than resolved intentions.
        </p>
      </div>

      {/* Technical Loudness Disclaimer */}
      {displayMeas && (
        <p className="text-[11px] text-slate-500 italic">
          Loudness and true-peak readings reflect technical encoding targets only and do not verify artistic balance or subjective mix quality.
        </p>
      )}

      {/* Bus Summaries (Narration / Music / Ambience / SFX) */}
      {Object.keys(busMeasurements).length > 0 && (
        <div className="space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Audio Bus Summary
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {BUS_ORDER.map((busKey) => {
              const bus = busMeasurements[busKey];
              if (!bus) return null;
              const meas = bus.post_duck_measurements || bus.pre_duck_measurements;
              return (
                <div
                  key={busKey}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-1"
                  data-testid={`bus-summary-${busKey}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">{BUS_LABELS[busKey]}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {bus.contribution_count}{" "}
                      {bus.contribution_count === 1 ? "layer" : "layers"}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-600 flex items-center justify-between">
                    <span>Max concurrent: {bus.max_concurrent_layers}</span>
                    {meas?.integrated_lufs != null && (
                      <span className="font-mono">
                        {meas.integrated_lufs.toFixed(1)} LUFS
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Audio-Only Remux Summary */}
      {audioRemux && (
        <div
          className="rounded-xl border border-indigo-200/80 bg-indigo-50/30 p-3.5 space-y-2 text-xs"
          data-testid="audio-remux-summary"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-indigo-950">
              Audio-Only Remux Outcome ({audioRemux.regeneration_mode})
            </span>
            <span className="font-mono text-[11px] text-indigo-700">
              {audioRemux.remux_elapsed_seconds.toFixed(2)}s remux time
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
            <div className="rounded bg-white border border-indigo-100 p-2">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">
                Uncaptioned Video Stream
              </span>
              <span className="font-semibold text-emerald-700">
                {audioRemux.video_stream_preserved
                  ? "✓ Losslessly Preserved (-c:v copy)"
                  : "⚠ Not Preserved"}
              </span>
            </div>

            <div className="rounded bg-white border border-indigo-100 p-2">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">
                Captioned Video Reuse
              </span>
              {audioRemux.reused_captioned ? (
                <span className="font-semibold text-emerald-700">
                  ✓ Reused &amp; Updated Sound
                </span>
              ) : (
                <span className="font-semibold text-amber-800">
                  ✗ Marked Stale ({audioRemux.captioned_skip_reason || "not eligible"})
                </span>
              )}
            </div>

            <div className="rounded bg-white border border-indigo-100 p-2">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">
                AAC Encode Attempts
              </span>
              <span className="font-mono font-semibold text-slate-800">
                {audioRemux.aac_encode_attempts}{" "}
                {Math.abs(audioRemux.aac_correction_applied_db) >= 0.05
                  ? `(trim ${audioRemux.aac_correction_applied_db.toFixed(2)} dB)`
                  : ""}
              </span>
            </div>

            <div className="rounded bg-white border border-indigo-100 p-2">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">
                AAC Peak Ceiling
              </span>
              {audioRemux.aac_peak_within_ceiling === false ? (
                <span className="font-semibold text-red-700">
                  ⚠ Overshoot (
                  {typeof audioRemux.aac_remaining_overshoot_db === "number"
                    ? `+${audioRemux.aac_remaining_overshoot_db.toFixed(2)} dB`
                    : "exceeded"}
                  )
                </span>
              ) : audioRemux.aac_peak_within_ceiling === true ? (
                <span className="font-semibold text-emerald-700">
                  ✓ Within Safety Ceiling
                </span>
              ) : (
                <span className="text-slate-500">—</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Non-Silence Omissions List */}
      {omissions.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 space-y-1.5 text-xs" data-testid="render-audio-omissions">
          <span className="font-bold text-amber-950 block">
            Omitted Audio Placements ({omissions.length})
          </span>
          <ul className="space-y-1 text-[11px] text-amber-900">
            {omissions.map((om, idx) => (
              <li key={idx} className="flex flex-wrap items-baseline gap-1.5">
                <span className="font-mono font-semibold bg-amber-100 px-1.5 py-0.5 rounded text-[10px]">
                  {om.intention_id}
                </span>
                <span className="font-mono text-[10px] text-amber-800">
                  [{om.reason_code}]
                </span>
                <span>{om.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Silence Cues Listed Separately (Never Presented as Failures or Mute Windows) */}
      {silenceOmissions.length > 0 && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-1 text-xs" data-testid="render-audio-silence-cues">
          <span className="font-bold text-indigo-950 block">
            Intentional Silence Intentions ({silenceOmissions.length})
          </span>
          <p className="text-[10px] text-indigo-800">
            Silence intentions do not emit audio clips or mute overlapping continuous music/ambience layers.
          </p>
        </div>
      )}

      {/* Warnings */}
      {mixWarnings.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
          <span className="font-bold block">Audio Mixing Warnings:</span>
          <ul className="list-disc list-inside text-[11px] space-y-0.5">
            {mixWarnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Read-Only Executed Audio Timeline */}
      {audioMix?.executed_timeline ? (
        <ExecutedAudioTimelineView
          timeline={audioMix.executed_timeline}
          assetNamesById={mergedAssetNames}
          isStale={isStale}
          staleReason={staleReason}
        />
      ) : (
        (audioMix?.mixed_count ?? 0) > 0 && (
          <p className="text-[11px] text-slate-400">
            Executed placement timeline timestamps were not present on this render payload.
          </p>
        )
      )}

      {/* Collapsible Technical Diagnostics */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setDiagOpen((prev) => !prev)}
          className="w-full flex items-center justify-between px-3 py-2 bg-slate-100 hover:bg-slate-200/80 cursor-pointer transition select-none text-left"
          data-testid="toggle-audio-diagnostics-btn"
        >
          <span className="font-semibold text-slate-700">
            Technical Audio &amp; Remux Diagnostics
          </span>
          <span className="text-slate-500 font-mono text-xs">
            {diagOpen ? "▲ Hide diagnostics" : "▼ Show diagnostics"}
          </span>
        </button>

        {diagOpen && (
          <div className="p-3.5 bg-white border-t border-slate-200 space-y-3">
            <div className="space-y-1.5">
              <MeasurementsRow
                label="Narration Reference"
                meas={audioMix?.narration_measurements}
              />
              <MeasurementsRow
                label="Pre-Master Mix"
                meas={audioMix?.pre_master_measurements}
              />
              <MeasurementsRow
                label="Final PCM Master"
                meas={audioMix?.final_pcm_measurements}
              />
              <MeasurementsRow
                label="Final Decoded AAC"
                meas={encodedMeas}
              />
            </div>

            {audioMix && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
                <div>
                  <span className="text-slate-400 block">Narration Gain:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {formatDb(audioMix.narration_gain_db, "dB")}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Master Trim:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {formatDb(audioMix.master_trim_db, "dB")}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Mix Time:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {audioMix.mixing_elapsed_seconds !== undefined
                      ? `${audioMix.mixing_elapsed_seconds.toFixed(2)}s`
                      : "—"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Sample Verified:</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {audioMix.sample_count_verified === false
                      ? `Drift (${audioMix.duration_error_samples ?? 0} samples)`
                      : "Exact"}
                  </span>
                </div>
              </div>
            )}

            {audioMix?.ducking && (
              <div className="rounded bg-slate-50 border border-slate-200 p-2.5 text-[11px] font-mono text-slate-600">
                Ducking: {audioMix.ducking.enabled ? "Enabled" : "Disabled"} • Music{" "}
                {audioMix.ducking.music_ratio}:1 ({audioMix.ducking.music_attack_ms}ms /{" "}
                {audioMix.ducking.music_release_ms}ms) • Ambience{" "}
                {audioMix.ducking.ambience_ratio}:1 ({audioMix.ducking.ambience_attack_ms}ms /{" "}
                {audioMix.ducking.ambience_release_ms}ms)
              </div>
            )}

            {clipGains.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Per-Clip Loudness Gain Decisions ({clipGains.length})
                </span>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
                  {clipGains.map((cg, idx) => (
                    <div
                      key={idx}
                      className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-700"
                    >
                      <span>
                        <strong>{cg.placement_id}</strong> ({cg.bus} • {cg.prominence})
                      </span>
                      <span>
                        measured={cg.measured_level_db.toFixed(1)}dB → target=
                        {cg.target_level_db.toFixed(1)}dB • gain=
                        {cg.applied_gain_db > 0 ? "+" : ""}
                        {cg.applied_gain_db.toFixed(1)}dB
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {audioRemux && (
              <div className="rounded bg-slate-50 border border-slate-200 p-2.5 text-[10px] font-mono text-slate-600 space-y-0.5 break-all">
                <div>audio_plan_identity_hash: {audioRemux.audio_plan_identity_hash}</div>
                <div>visual_render_identity_hash: {audioRemux.visual_render_identity_hash}</div>
                <div>encoded_audio_stream_hash: {audioRemux.encoded_audio_stream_hash}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
