"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, formatErrorMessage } from "@/lib/api";
import type {
  AudioAssetType,
  AudioLibraryAssetOut,
  AudioLibraryListParams,
} from "@/lib/types";
import { AUDIO_ASSET_TYPES, AUDIO_CATEGORY_LABELS } from "@/lib/audio";
import { AudioPreviewPlayer } from "./AudioPreviewPlayer";

interface AudioLibraryBrowserProps {
  compact?: boolean;
  initialAssetType?: AudioAssetType | "all";
  pageSize?: number;
}

const CATEGORY_BADGES: Record<AudioAssetType, string> = {
  music: "bg-indigo-50 text-indigo-700 border-indigo-200",
  ambience: "bg-teal-50 text-teal-700 border-teal-200",
  sfx: "bg-amber-50 text-amber-800 border-amber-200",
};

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AssetDetailDrawer({
  assetId,
  initialAsset,
  onClose,
}: {
  assetId: string;
  initialAsset: AudioLibraryAssetOut;
  onClose: () => void;
}) {
  const { data: fetchedAsset, isLoading, isError, error } = useQuery({
    queryKey: ["audio-library-asset", assetId],
    queryFn: () => api.audioLibrary.getAsset(assetId),
    initialData: initialAsset,
    staleTime: 60 * 1000,
  });

  const asset = fetchedAsset ?? initialAsset;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
        data-testid="audio-asset-detail-modal"
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  CATEGORY_BADGES[asset.asset_type]
                }`}
              >
                {AUDIO_CATEGORY_LABELS[asset.asset_type]}
              </span>
              {asset.eligible_for_production ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ✓ Production Eligible
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                  Excluded from Production
                </span>
              )}
              <span className="font-mono text-[10px] text-slate-500">{asset.id}</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 truncate">{asset.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 rounded-lg p-1 text-xl leading-none cursor-pointer"
            aria-label="Close detail"
          >
            &times;
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 text-xs">
          {isLoading && (
            <p className="text-[11px] text-slate-400">Refreshing metadata...</p>
          )}
          {isError && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
              Showing cached summary ({formatErrorMessage(error)}).
            </p>
          )}

          {!asset.eligible_for_production && asset.exclusion_reason && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-rose-900">
              <span className="font-bold block">Exclusion Reason:</span>
              <span>{asset.exclusion_reason}</span>
            </div>
          )}

          <p className="text-slate-700 leading-relaxed">
            {asset.description || <span className="italic text-slate-400">No description.</span>}
          </p>

          <AudioPreviewPlayer
            assetId={asset.id}
            assetName={asset.name}
            durationSeconds={asset.duration_seconds}
            availableOnDisk={asset.available_on_disk}
            label="Original source recording (read-only preview)"
          />

          {/* Technical & Loop Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Duration</span>
              <span className="font-mono font-semibold text-slate-800">
                {asset.duration_seconds.toFixed(2)}s
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Format</span>
              <span className="font-mono font-semibold text-slate-800">
                {asset.format.toUpperCase()} • {asset.sample_rate}Hz • {asset.channels}ch
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Size</span>
              <span className="font-mono font-semibold text-slate-800">
                {formatFileSize(asset.file_size_bytes)}
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Looping</span>
              <span className="font-semibold text-slate-800">
                {asset.loop_verified
                  ? "✓ Loop Verified"
                  : asset.loop_suitable
                  ? "Loop Suitable (Unverified)"
                  : "Non-Looping"}
              </span>
            </div>
          </div>

          {/* Loudness */}
          {asset.loudness && (
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 flex flex-wrap gap-4 font-mono text-[11px] text-slate-700">
              <span>
                LUFS:{" "}
                {asset.loudness.integrated_lufs != null
                  ? `${asset.loudness.integrated_lufs.toFixed(1)} LUFS`
                  : "—"}
              </span>
              <span>
                True Peak:{" "}
                {asset.loudness.true_peak_dbtp != null
                  ? `${asset.loudness.true_peak_dbtp.toFixed(2)} dBTP`
                  : "—"}
              </span>
              <span>
                RMS:{" "}
                {asset.loudness.rms_dbfs != null
                  ? `${asset.loudness.rms_dbfs.toFixed(1)} dBFS`
                  : "—"}
              </span>
            </div>
          )}

          {/* License & Attribution */}
          <div className="rounded-xl border border-slate-200 p-3 space-y-1.5 bg-slate-50/40">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Licensing &amp; Provenance
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-700">
              <span>
                <strong>License:</strong> {asset.license.license_id} ({asset.license.verification_status})
              </span>
              <span>
                <strong>Provider:</strong> {asset.license.source_provider}
              </span>
              {asset.license.creator && (
                <span>
                  <strong>Creator:</strong> {asset.license.creator}
                </span>
              )}
              <span>
                <strong>Commercial Use:</strong>{" "}
                {asset.license.commercial_use_allowed ? "Allowed" : "Restricted"}
              </span>
            </div>
            {asset.license.attribution_required && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                Attribution Required: {asset.license.attribution_text || "Creator attribution required"}
              </p>
            )}
          </div>

          {/* Usable Regions */}
          {asset.usable_regions.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Usable Regions ({asset.usable_regions.length})
              </span>
              <div className="space-y-1.5">
                {asset.usable_regions.map((reg, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-800">
                        {reg.start_sec.toFixed(2)}s – {reg.end_sec.toFixed(2)}s
                        {reg.event_identity ? ` (${reg.event_identity})` : ""}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                          reg.verification_status === "verified"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {reg.verification_status}
                      </span>
                    </div>
                    {reg.description && <p className="text-slate-600">{reg.description}</p>}
                    {reg.quality_limitations.length > 0 && (
                      <p className="text-amber-800 text-[10px]">
                        Limitations: {reg.quality_limitations.join("; ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quality Notes & Tags */}
          {asset.quality_notes.length > 0 && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 space-y-0.5">
              <span className="font-bold block">Quality Notes &amp; Limitations:</span>
              {asset.quality_notes.map((qn, idx) => (
                <p key={idx}>• {qn}</p>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1 pt-1">
            {asset.tags.map((t) => (
              <span
                key={`tag-${t}`}
                className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] text-slate-700"
              >
                #{t}
              </span>
            ))}
            {asset.moods.map((m) => (
              <span
                key={`mood-${m}`}
                className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-100 text-[10px] text-indigo-700"
              >
                mood: {m}
              </span>
            ))}
            {asset.environments.map((env) => (
              <span
                key={`env-${env}`}
                className="px-2 py-0.5 rounded bg-teal-50 border border-teal-100 text-[10px] text-teal-700"
              >
                env: {env}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AudioLibraryBrowser({
  compact = false,
  initialAssetType = "all",
  pageSize = 24,
}: AudioLibraryBrowserProps) {
  const [searchText, setSearchText] = useState("");
  const [assetType, setAssetType] = useState<AudioAssetType | "all">(initialAssetType);
  const [eligibilityFilter, setEligibilityFilter] = useState<"all" | "eligible" | "excluded">("all");
  const [moodFilter, setMoodFilter] = useState("");
  const [environmentFilter, setEnvironmentFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [loopSuitableOnly, setLoopSuitableOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const [inspectedAsset, setInspectedAsset] = useState<AudioLibraryAssetOut | null>(null);

  const queryParams: AudioLibraryListParams = {
    ...(searchText.trim() && { q: searchText.trim() }),
    ...(assetType !== "all" && { asset_type: assetType }),
    ...(eligibilityFilter === "eligible" && { eligible_only: true }),
    ...(eligibilityFilter === "excluded" && { eligible_only: false }),
    ...(moodFilter.trim() && { mood: moodFilter.trim() }),
    ...(environmentFilter.trim() && { environment: environmentFilter.trim() }),
    ...(tagFilter.trim() && { tag: tagFilter.trim() }),
    ...(loopSuitableOnly && { loop_suitable: true }),
    limit: pageSize,
    offset,
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["audio-library", queryParams],
    queryFn: () => api.audioLibrary.listAssets(queryParams),
    staleTime: 30 * 1000,
  });

  const resetPaginationAndSet = (updater: () => void) => {
    setOffset(0);
    updater();
  };

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const currentStart = total === 0 ? 0 : offset + 1;
  const currentEnd = Math.min(offset + items.length, total);
  const hasPrev = offset > 0;
  const hasNext = offset + items.length < total;

  return (
    <div className="space-y-4" data-testid="audio-library-browser">
      {/* Header & Read-Only Scope Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Verified Local Audio Library
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Read-only browser of registered music, ambience, and SFX recordings. Assets are automatically resolved server-side from creative intentions.
            </p>
          </div>
          {data && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                {data.total} Matching
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                {data.eligible_count} Eligible
              </span>
              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-semibold">
                {data.excluded_count} Excluded
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-500 border border-slate-200 font-mono">
                Auto-Discovery: {data.auto_discovery_enabled ? "ON" : "OFF"}
              </span>
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs pt-2 border-t border-slate-100">
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              Search Recordings
            </label>
            <input
              type="search"
              value={searchText}
              onChange={(e) => resetPaginationAndSet(() => setSearchText(e.target.value))}
              placeholder="Search by sound description, tags, events (e.g. ocean, wood creak)..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white"
              data-testid="audio-library-search-input"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              Category
            </label>
            <select
              value={assetType}
              onChange={(e) =>
                resetPaginationAndSet(() =>
                  setAssetType(e.target.value as AudioAssetType | "all")
                )
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white"
              data-testid="audio-library-category-filter"
            >
              <option value="all">All Categories</option>
              {AUDIO_ASSET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {AUDIO_CATEGORY_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              Production Eligibility
            </label>
            <select
              value={eligibilityFilter}
              onChange={(e) =>
                resetPaginationAndSet(() =>
                  setEligibilityFilter(e.target.value as "all" | "eligible" | "excluded")
                )
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white"
              data-testid="audio-library-eligibility-filter"
            >
              <option value="all">All Assets</option>
              <option value="eligible">Production Eligible Only</option>
              <option value="excluded">Excluded / Ineligible Only</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              Mood
            </label>
            <input
              type="text"
              value={moodFilter}
              onChange={(e) => resetPaginationAndSet(() => setMoodFilter(e.target.value))}
              placeholder="e.g. tense, calm"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white"
              data-testid="audio-library-mood-filter"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              Environment
            </label>
            <input
              type="text"
              value={environmentFilter}
              onChange={(e) =>
                resetPaginationAndSet(() => setEnvironmentFilter(e.target.value))
              }
              placeholder="e.g. harbor, forest"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white"
              data-testid="audio-library-environment-filter"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
              Tag
            </label>
            <input
              type="text"
              value={tagFilter}
              onChange={(e) => resetPaginationAndSet(() => setTagFilter(e.target.value))}
              placeholder="e.g. wood, waves"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white"
              data-testid="audio-library-tag-filter"
            />
          </div>

          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={loopSuitableOnly}
                onChange={(e) =>
                  resetPaginationAndSet(() => setLoopSuitableOnly(e.target.checked))
                }
                className="rounded border-slate-300 text-indigo-600"
                data-testid="audio-library-loop-filter"
              />
              <span>Loop-Suitable Only</span>
            </label>
          </div>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-3"
          data-testid="audio-library-loading"
        >
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 rounded-xl border border-slate-200 bg-white p-4 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Error State */}
      {isError && (
        <div
          className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-900 flex items-center justify-between gap-3"
          data-testid="audio-library-error"
        >
          <div>
            <p className="font-bold">Failed to load audio library</p>
            <p className="mt-0.5 text-rose-800">{formatErrorMessage(error)}</p>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && items.length === 0 && (
        <div
          className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-2"
          data-testid="audio-library-empty"
        >
          <p className="text-sm font-semibold text-slate-700">No matching audio recordings</p>
          <p className="text-xs text-slate-500">
            Try clearing filters or searching with broader factual terms.
          </p>
        </div>
      )}

      {/* Asset List */}
      {!isLoading && !isError && items.length > 0 && (
        <>
          <div
            className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}
            data-testid="audio-library-list"
          >
            {items.map((asset) => {
              const verifiedRegions = asset.usable_regions.filter(
                (r) => r.verification_status === "verified"
              );

              return (
                <div
                  key={asset.id}
                  className={`rounded-xl border p-4 space-y-2.5 shadow-2xs ${
                    asset.eligible_for_production
                      ? "bg-white border-slate-200"
                      : "bg-slate-50/70 border-rose-200/80"
                  }`}
                  data-testid={`library-asset-card-${asset.id}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            CATEGORY_BADGES[asset.asset_type]
                          }`}
                        >
                          {AUDIO_CATEGORY_LABELS[asset.asset_type]}
                        </span>
                        {asset.eligible_for_production ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ Eligible
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                            Excluded
                          </span>
                        )}
                        <span className="font-mono text-[10px] text-slate-500">
                          {asset.duration_seconds.toFixed(1)}s
                        </span>
                        {asset.loop_verified ? (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px]">
                            Loop Verified
                          </span>
                        ) : asset.loop_suitable ? (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10px]">
                            Loop Suitable
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-xs font-bold text-slate-900 truncate">
                        {asset.name}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => setInspectedAsset(asset)}
                      className="shrink-0 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      data-testid={`inspect-asset-${asset.id}`}
                    >
                      Details
                    </button>
                  </div>

                  {asset.description && (
                    <p className="text-[11px] text-slate-600 line-clamp-2">
                      {asset.description}
                    </p>
                  )}

                  {!asset.eligible_for_production && asset.exclusion_reason && (
                    <div
                      className="rounded-md bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[10px] text-rose-800"
                      data-testid={`exclusion-reason-${asset.id}`}
                    >
                      <strong>Excluded:</strong> {asset.exclusion_reason}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
                    <span>
                      License: <strong className="text-slate-700">{asset.license.license_id}</strong>{" "}
                      ({asset.license.source_provider})
                    </span>
                    {asset.license.attribution_required && (
                      <span className="text-amber-700 font-semibold">Attribution required</span>
                    )}
                    {asset.usable_regions.length > 0 && (
                      <span>
                        Regions: {asset.usable_regions.length} ({verifiedRegions.length} verified)
                      </span>
                    )}
                    {asset.quality_notes.length > 0 && (
                      <span className="text-amber-700">
                        {asset.quality_notes.length} quality note(s)
                      </span>
                    )}
                  </div>

                  <AudioPreviewPlayer
                    assetId={asset.id}
                    assetName={asset.name}
                    durationSeconds={asset.duration_seconds}
                    availableOnDisk={asset.available_on_disk}
                    compact={true}
                    label="Original recording preview"
                  />
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
            <span>
              Showing <strong>{currentStart}</strong>–<strong>{currentEnd}</strong> of{" "}
              <strong>{total}</strong> recordings {isFetching ? "(updating...)" : ""}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOffset(Math.max(0, offset - pageSize))}
                disabled={!hasPrev}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                data-testid="audio-library-prev-page"
              >
                &larr; Previous
              </button>
              <button
                type="button"
                onClick={() => setOffset(offset + pageSize)}
                disabled={!hasNext}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                data-testid="audio-library-next-page"
              >
                Next &rarr;
              </button>
            </div>
          </div>
        </>
      )}

      {inspectedAsset && (
        <AssetDetailDrawer
          assetId={inspectedAsset.id}
          initialAsset={inspectedAsset}
          onClose={() => setInspectedAsset(null)}
        />
      )}
    </div>
  );
}
