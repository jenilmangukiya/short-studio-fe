"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ImageItem, ImagesMeta, StoryboardScene, JobOut } from "@/lib/types";
import { api, formatErrorMessage } from "@/lib/api";
import { getCurrentEditingItem, readImageRevisionFields } from "@/lib/image-revisions";
import { getImageLabel, getImageLabelsByIds, getImageProgress } from "@/lib/images-ui";
import { CollapsibleJson } from "./CollapsibleJson";
import { AuthenticatedImage } from "./AuthenticatedImage";
import { ImagePreviewModal } from "./ImagePreviewModal";

interface ImagesOutputViewProps {
  videoId: string;
  output: unknown;
  isMock?: boolean;
  isStale?: boolean;
  isRunning?: boolean;
  storyboardScenes?: StoryboardScene[];
  activeEditJob?: JobOut;
  latestEditJob?: JobOut;
  editsDisabled?: boolean;
}

interface ValidatedImagesOutput {
  items: ImageItem[];
  complete: boolean;
  warnings: string[];
  meta?: ImagesMeta;
  mock?: boolean;
}

/**
 * Defensively parses and validates the output from the image-generation step.
 * Supports standard wrapped { images: { items: [...], complete: ... } }
 * as well as direct items array or flat shapes.
 */
function parseAndValidateImages(output: unknown): ValidatedImagesOutput | null {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return null;
  }

  const o = output as Record<string, unknown>;

  let rawItems: unknown[] | null = null;
  let complete = false;

  if (o.images && typeof o.images === "object" && !Array.isArray(o.images)) {
    const imgObj = o.images as Record<string, unknown>;
    if (Array.isArray(imgObj.items)) {
      rawItems = imgObj.items;
    }
    complete = Boolean(imgObj.complete);
  } else if (Array.isArray(o.images)) {
    rawItems = o.images;
  } else if (Array.isArray(o.items)) {
    rawItems = o.items;
  }

  if (!rawItems) {
    return null;
  }

  const validItems: ImageItem[] = [];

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

    const status = typeof it.status === "string" ? it.status : "ok";
    const file = typeof it.file === "string" ? it.file : null;
    const prompt = typeof it.prompt === "string" ? it.prompt : "";
    const prompt_hash = typeof it.prompt_hash === "string" ? it.prompt_hash : "";
    const reused = Boolean(it.reused);
    const model = typeof it.model === "string" ? it.model : "";
    const size = typeof it.size === "string" ? it.size : "1024x1536";
    const quality = typeof it.quality === "string" ? it.quality : "standard";

    const latency_seconds =
      typeof it.latency_seconds === "number" && Number.isFinite(it.latency_seconds)
        ? it.latency_seconds
        : 0;

    const est_cost_usd =
      typeof it.est_cost_usd === "number" && Number.isFinite(it.est_cost_usd)
        ? it.est_cost_usd
        : null;

    const input_tokens =
      typeof it.input_tokens === "number" && Number.isFinite(it.input_tokens)
        ? it.input_tokens
        : null;

    const output_tokens =
      typeof it.output_tokens === "number" && Number.isFinite(it.output_tokens)
        ? it.output_tokens
        : null;

    const total_tokens =
      typeof it.total_tokens === "number" && Number.isFinite(it.total_tokens)
        ? it.total_tokens
        : null;

    const id = typeof it.id === "string" ? it.id : undefined;
    const beat_id = typeof it.beat_id === "string" ? it.beat_id : undefined;
    const order = typeof it.order === "number" && Number.isFinite(it.order) ? it.order : undefined;
    const source_image_id =
      typeof it.source_image_id === "string"
        ? it.source_image_id
        : it.source_image_id === null
        ? null
        : undefined;

    const error = typeof it.error === "string" ? it.error : null;

    validItems.push({
      index: idx,
      id,
      beat_id,
      order,
      source_image_id,
      status,
      file,
      prompt,
      prompt_hash,
      reused,
      model,
      size,
      quality,
      latency_seconds,
      est_cost_usd,
      input_tokens,
      output_tokens,
      total_tokens,
      error,
      ...readImageRevisionFields(it),
    });
  }

  const warnings = Array.isArray(o.warnings)
    ? (o.warnings.filter((w) => typeof w === "string") as string[])
    : [];

  const meta =
    o.meta && typeof o.meta === "object" && !Array.isArray(o.meta)
      ? (o.meta as ImagesMeta)
      : undefined;

  const mock = Boolean(o.mock || meta?.mock);

  return {
    items: validItems,
    complete,
    warnings,
    meta,
    mock,
  };
}

export function ImagesOutputView({
  videoId,
  output,
  isMock = false,
  isStale = false,
  isRunning = false,
  storyboardScenes,
  activeEditJob,
  latestEditJob,
  editsDisabled = false,
}: ImagesOutputViewProps) {
  const [previewScene, setPreviewScene] = useState<ImageItem | null>(null);
  const [editing, setEditing] = useState<ImageItem | null>(null);
  const [feedback, setFeedback] = useState("");
  const [disableEditRetries, setDisableEditRetries] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [submittedEditJob, setSubmittedEditJob] = useState<JobOut | null>(null);
  const [restoreError, setRestoreError] = useState<{ beatId: string; message: string } | null>(null);
  const queryClient = useQueryClient();
  const invalidatedEditRef = useRef<string | null>(null);

  const parsed = parseAndValidateImages(output);

  useEffect(() => {
    if (latestEditJob?.status !== "completed" || invalidatedEditRef.current === latestEditJob.id) return;
    invalidatedEditRef.current = latestEditJob.id;
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ["video", videoId] }),
      queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] }),
      queryClient.invalidateQueries({ queryKey: ["video-blob", videoId] }),
      queryClient.invalidateQueries({ queryKey: ["video-subtitles", videoId] }),
    ]);
  }, [latestEditJob?.id, latestEditJob?.status, queryClient, videoId]);

  const isEditOpen = editing !== null;
  const hasTypedFeedback = feedback.trim().length > 0;
  useEffect(() => {
    // Keep the window open while an unsent instruction is typed in
    if (!isEditOpen || editSubmitting || (hasTypedFeedback && !submittedEditJob)) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setEditing(null);
      setSubmittedEditJob(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isEditOpen, editSubmitting, hasTypedFeedback, submittedEditJob]);

  // Fallback to raw JSON viewer if payload shape is completely unrecognizable
  if (!parsed && !isRunning) {
    return (
      <CollapsibleJson
        data={output}
        mock={isMock}
        defaultOpen={true}
        label="Images payload (unrecognized shape)"
      />
    );
  }

  const items = parsed?.items || [];
  const editingImage = getCurrentEditingItem(items, editing);
  const warnings = parsed?.warnings || [];
  const meta = parsed?.meta;
  const isActuallyMock = isMock || Boolean(parsed?.mock);
  const submittingBeat = activeEditJob?.target_beat_id;
  const dialogEditJob = submittedEditJob
    ? (latestEditJob?.id === submittedEditJob.id ? latestEditJob : submittedEditJob)
    : undefined;

  const submitEdit = async () => {
    const beatId = editingImage?.beat_id || editingImage?.id;
    if (!editingImage || !beatId) return;
    setEditSubmitting(true);
    setEditError(null);
    try {
      const queuedJob = await api.videos.editBeatImage(videoId, beatId, feedback, editingImage.image_revision_id || "legacy", disableEditRetries);
      setSubmittedEditJob(queuedJob);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["video", videoId] }),
        queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] }),
      ]);
    } catch (error) {
      setEditError(formatErrorMessage(error));
    } finally {
      setEditSubmitting(false);
    }
  };
  const restoreImage = async (item: ImageItem, revisionId: string) => {
    const beatId = item.beat_id || item.id;
    if (!beatId) return;
    setRestoreError(null);
    try {
      await api.videos.restoreBeatImage(videoId, beatId, revisionId, item.image_revision_id || "legacy");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["video", videoId] }),
        queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] }),
        queryClient.invalidateQueries({ queryKey: ["video-blob", videoId] }),
        queryClient.invalidateQueries({ queryKey: ["video-subtitles", videoId] }),
      ]);
    } catch (error) {
      setRestoreError({ beatId, message: formatErrorMessage(error) });
    }
  };

  // Map storyboard scenes for quick lookup by scene index
  const storyboardMap = new Map<number, StoryboardScene>();
  if (storyboardScenes) {
    for (const sc of storyboardScenes) {
      storyboardMap.set(sc.index, sc);
    }
  }

  const progress = getImageProgress(items, storyboardScenes);
  const failedCount = items.filter((it) => it.status === "failed").length;
  const reusedCount = items.filter((it) => it.status === "ok" && it.reused).length;
  const generatedCount = progress.ready - reusedCount;

  // Build combined display list:
  // Each generated item corresponds to a specific visual shot / beat (or scene).
  interface DisplayScene {
    item?: ImageItem;
    storyboardScene?: StoryboardScene;
    matchingBeat?: StoryboardScene["visual_beats"] extends (infer U)[] | undefined ? U : never;
    index: number;
    key: string;
    isGenerating?: boolean;
    isPending?: boolean;
  }

  const displayList: DisplayScene[] = [];

  if (items.length > 0) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sb = storyboardMap.get(it.index);
      const matchingBeat = sb?.visual_beats?.find(
        (b) =>
          (it.beat_id && b.id === it.beat_id) ||
          (it.id && b.id === it.id) ||
          (it.order !== undefined && b.order === it.order)
      );

      displayList.push({
        item: it,
        storyboardScene: sb,
        matchingBeat,
        index: it.index,
        key: `img-${it.index}-${it.beat_id || it.id || it.order || i}`,
      });
    }

    if (isRunning && storyboardScenes) {
      for (const sb of storyboardScenes) {
        const planned = sb.visual_beats?.length || 1;
        const existing = items.filter((it) => it.index === sb.index).length;
        for (let n = existing; n < planned; n++) {
          displayList.push({
            storyboardScene: sb,
            matchingBeat: sb.visual_beats?.[n],
            index: sb.index,
            key: `pending-${sb.index}-${n}`,
            isPending: true,
          });
        }
      }
      displayList.sort((a, b) => a.index - b.index);
    }
  } else if (storyboardScenes && storyboardScenes.length > 0) {
    let encounteredFirstUnready = false;
    for (const sb of storyboardScenes) {
      const isGen = isRunning && !encounteredFirstUnready;
      encounteredFirstUnready = true;
      const planned = sb.visual_beats?.length || 1;
      for (let n = 0; n < planned; n++) {
        displayList.push({
          storyboardScene: sb,
          matchingBeat: sb.visual_beats?.[n],
          index: sb.index,
          key: `sb-${sb.index}-${n}`,
          isGenerating: isGen && n === 0,
          isPending: !(isGen && n === 0),
        });
      }
    }
  }

  const currentPreviewStoryboard = previewScene
    ? storyboardMap.get(previewScene.index)
    : undefined;

  const currentPreviewBeat = previewScene && currentPreviewStoryboard?.visual_beats
    ? currentPreviewStoryboard.visual_beats.find(
        (b) =>
          (previewScene.beat_id && b.id === previewScene.beat_id) ||
          (previewScene.id && b.id === previewScene.id) ||
          (previewScene.order !== undefined && b.order === previewScene.order)
      )
    : undefined;

  return (
    <div className="space-y-4">
      {/* Stale Warning Banner */}
      {isStale && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-900 flex items-start gap-3">
          <span className="text-lg">⏳</span>
          <div>
            <p className="font-bold text-amber-950">These images are out of date</p>
            <p className="mt-0.5 text-amber-900">
              Something changed in an earlier step. New images will be made when you run this step again.
            </p>
          </div>
        </div>
      )}

      {warnings.length > 0 && (
        <details className="rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
          <summary className="cursor-pointer px-4 py-2.5 font-semibold">
            ⚠️ {warnings.length} {warnings.length === 1 ? "warning" : "warnings"}
          </summary>
          <ul className="list-disc list-inside space-y-1 px-4 pb-3">
            {warnings.map((warning, idx) => (
              <li key={idx}>{String(warning)}</li>
            ))}
          </ul>
        </details>
      )}

      {/* Status line */}
      {isRunning && progress.total > 0 ? (
        <div className="space-y-1.5" data-testid="images-progress">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-blue-700 flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-blue-600 animate-ping" />
              Making your images ({progress.ready} of {progress.total} ready)
            </span>
            <span className="font-semibold text-blue-900">{progress.percent}%</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden bg-slate-100 border border-slate-200">
            <div
              className="h-full bg-indigo-600 transition-all duration-300 rounded-full"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      ) : items.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-slate-600">
            {progress.ready < progress.total
              ? `${progress.ready} of ${progress.total} images ready`
              : `${progress.total} ${progress.total === 1 ? "image" : "images"}`}
            {isActuallyMock && " • Test images"}
          </p>
          {failedCount > 0 && !isStale && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {failedCount} {failedCount === 1 ? "image" : "images"} could not be made. Use Rerun Step to try again.
            </p>
          )}
        </div>
      ) : null}

      {/* Empty State when no items and not running */}
      {displayList.length === 0 && !isRunning && (
        <div className="py-14 text-center rounded-xl border border-dashed border-slate-200 bg-white p-6">
          <div className="text-3xl mb-2">🖼️</div>
          <h3 className="text-sm font-bold text-slate-800">No images yet</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
            Run this step to make the images for your scenes.
          </p>
        </div>
      )}

      {/* Gallery Grid of Portrait Scene Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {displayList.map((entry) => {
          const item = entry.item;
          const sbScene = entry.storyboardScene || (item ? storyboardMap.get(item.index) : undefined);
          const matchingBeat = entry.matchingBeat;
          const sceneIndex = entry.index;
          const narration = matchingBeat?.narration_text || sbScene?.narration || "";
          const isThisEditing = Boolean(item && submittingBeat && (item.beat_id === submittingBeat || item.id === submittingBeat));
          const durationSec = matchingBeat?.duration_seconds ?? sbScene?.est_seconds;

          // 1. Scene currently generating
          if (entry.isGenerating) {
            return (
              <div
                key={entry.key}
                className="bg-white rounded-xl border border-blue-300 ring-2 ring-blue-100 p-3.5 shadow-sm space-y-3 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                    <span className="flex h-5 px-1.5 items-center justify-center rounded bg-blue-50 text-blue-700 font-bold text-[11px] border border-blue-200">
                      Scene {sceneIndex}
                    </span>
                    <span className="text-[10px] font-semibold text-blue-600 flex items-center gap-1 animate-pulse">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                      Generating...
                    </span>
                  </div>

                  {/* Shimmering Portrait Placeholder */}
                  <div className="relative aspect-[9/16] rounded-lg overflow-hidden bg-slate-900 flex flex-col items-center justify-center text-slate-400 border border-slate-800">
                    <div className="inline-block h-7 w-7 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent mb-2" />
                    <span className="text-xs font-semibold text-indigo-300">Making this image...</span>
                  </div>
                </div>

                {narration && (
                  <p className="text-xs text-slate-600 line-clamp-2 italic font-serif mt-2">
                    &ldquo;{narration}&rdquo;
                  </p>
                )}
              </div>
            );
          }

          // 2. Upcoming / Pending scene
          if (entry.isPending) {
            return (
              <div
                key={entry.key}
                className="bg-white/80 rounded-xl border border-dashed border-slate-300 p-3.5 space-y-3 flex flex-col justify-between opacity-70"
              >
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                    <span className="flex h-5 px-1.5 items-center justify-center rounded bg-slate-100 text-slate-600 font-bold text-[11px]">
                      Scene {sceneIndex}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400">Waiting</span>
                  </div>

                  <div className="aspect-[9/16] rounded-lg bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-slate-400">
                    <span className="text-xl mb-1 opacity-40">⏳</span>
                    <span className="text-xs font-medium text-slate-500">Not made yet</span>
                  </div>
                </div>

                {narration && (
                  <p className="text-xs text-slate-500 line-clamp-2 italic font-serif mt-2">
                    &ldquo;{narration}&rdquo;
                  </p>
                )}
              </div>
            );
          }

          // 3. Completed or Failed Scene Card
          if (!item) return null;

          const beatId = item.beat_id || item.id;
          const label = getImageLabel(item, items);
          const canView = !isStale && item.status === "ok" && Boolean(item.file);
          const lockActions = editsDisabled || Boolean(submittingBeat);
          // Newest first. The last saved version is the image shown before the latest change.
          const olderVersions = [...(item.revisions ?? [])].reverse();
          const sharedWith = getImageLabelsByIds(item.reused_dependents ?? [], items);

          return (
            <div
              key={entry.key}
              className="group bg-white rounded-xl border border-slate-200 hover:border-indigo-300 hover:shadow-md transition-all duration-150 p-3.5 flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-bold text-xs text-slate-800">{label}</span>
                  {durationSec !== undefined && (
                    <span className="text-[11px] text-slate-400">{Math.round(durationSec)}s</span>
                  )}
                </div>

                {/* Portrait Thumbnail Container with Click-to-Preview */}
                <div
                  onClick={() => {
                    if (canView) setPreviewScene(item);
                  }}
                  className={`group/thumb relative aspect-[9/16] rounded-lg overflow-hidden border border-slate-200 shadow-2xs ${
                    canView ? "cursor-pointer" : "cursor-default"
                  }`}
                >
                  <AuthenticatedImage
                    videoId={videoId}
                    beatId={item.beat_id || item.id}
                    sceneIndex={item.index}
                    promptHash={`${item.prompt_hash}:${item.image_revision_id || "legacy"}`}
                    status={item.status}
                    hasFile={Boolean(item.file)}
                    isStale={isStale}
                    alt={label}
                    aspectRatio="aspect-[9/16]"
                    imgClassName="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-200"
                    errorMessage={item.error}
                  />

                  {canView && (
                    <button
                      type="button"
                      aria-label={`View ${label} larger`}
                      className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-white shadow-lg opacity-0 transition-opacity group-hover/thumb:opacity-100 focus-visible:opacity-100 cursor-pointer"
                    >
                      🔍 View larger
                    </button>
                  )}
                </div>

                {/* Narration Snippet */}
                {narration && (
                  <p
                    className="text-xs text-slate-700 leading-relaxed font-serif line-clamp-2 mt-2.5"
                    title={narration}
                  >
                    &ldquo;{narration}&rdquo;
                  </p>
                )}
              </div>

              {canView && beatId && (
                <div className="space-y-2 text-xs">
                  <button
                    type="button"
                    disabled={lockActions}
                    onClick={() => { setEditing(item); setFeedback(""); setEditError(null); setSubmittedEditJob(null); }}
                    className="w-full rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 font-semibold text-indigo-800 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isThisEditing
                      ? activeEditJob?.status === "queued" ? "Waiting to start…" : "Changing image…"
                      : "Edit Image"}
                  </button>
                  {olderVersions.length > 0 && (
                    <button
                      type="button"
                      disabled={lockActions}
                      onClick={() => void restoreImage(item, olderVersions[0].image_revision_id!)}
                      className="w-full rounded-md border border-slate-200 hover:bg-slate-50 px-2.5 py-1.5 text-slate-700 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      ↩ Previous image
                    </button>
                  )}
                  {olderVersions.length > 1 && (
                    <details className="text-slate-600">
                      <summary className="cursor-pointer">Older images ({olderVersions.length - 1})</summary>
                      <div className="mt-1.5 space-y-1">
                        {olderVersions.slice(1).map((version, n) => (
                          <button
                            key={`${version.image_revision_id}-${n}`}
                            type="button"
                            disabled={lockActions}
                            onClick={() => void restoreImage(item, version.image_revision_id!)}
                            className="block text-left text-indigo-700 hover:underline cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {version.saved_at
                              ? `Used until ${new Date(version.saved_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`
                              : `${n + 2} changes ago`}
                          </button>
                        ))}
                      </div>
                    </details>
                  )}
                  {sharedWith.length > 0 && (
                    <p className="text-amber-800">Still using the earlier image: {sharedWith.join("; ")}</p>
                  )}
                  {restoreError?.beatId === beatId && (
                    <p role="alert" className="text-red-700">{restoreError.message}</p>
                  )}
                  {!activeEditJob && latestEditJob?.target_beat_id === beatId && ["dead_letter", "failed"].includes(latestEditJob.status) && (
                    <p role="alert" className="text-red-700 line-clamp-3">
                      {latestEditJob.error || latestEditJob.attempt_error || "The image could not be changed."}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <details className="rounded-xl border border-slate-200 bg-white" data-testid="images-technical-details">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-800">Technical details</summary>
        <div className="space-y-3 border-t border-slate-100 p-4">
          {meta && (
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
              {[
                ["Provider and model", [meta.provider, meta.model].filter(Boolean).join(" : ") || "N/A"],
                ["AI cost", typeof meta.est_cost_usd === "number" ? `$${meta.est_cost_usd.toFixed(4)}` : "Not reported"],
                ["Time taken", typeof meta.latency_seconds === "number" ? `${meta.latency_seconds.toFixed(2)}s` : "N/A"],
                ["Tokens (in / out)", `${meta.input_tokens ?? "N/A"} / ${meta.output_tokens ?? "N/A"}`],
                ["New / reused / failed", `${generatedCount} / ${reusedCount} / ${failedCount}`],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-slate-400">{name}</dt>
                  <dd className="font-medium text-slate-800">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <CollapsibleJson data={output} mock={isActuallyMock} label="Raw Output" />
        </div>
      </details>

      {/* Image Preview Modal */}
      {previewScene && (
        <ImagePreviewModal
          videoId={videoId}
          item={previewScene}
          allItems={items.filter((it) => it.status === "ok" && it.file)}
          narrationSnippet={currentPreviewBeat?.narration_text || currentPreviewStoryboard?.narration}
          shotType={currentPreviewBeat?.shot_type}
          isOpen={Boolean(previewScene)}
          onClose={() => setPreviewScene(null)}
          onSelectScene={(newItem) => setPreviewScene(newItem)}
          isStale={isStale}
        />
      )}
      {editingImage && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-image-title">
          <div className="grid max-h-[90vh] w-full max-w-3xl grid-cols-1 gap-5 overflow-auto rounded-xl bg-white p-5 md:grid-cols-2">
            <div><h2 id="edit-image-title" className="mb-2 text-lg font-bold">Edit scene image</h2><AuthenticatedImage videoId={videoId} beatId={editingImage.beat_id || editingImage.id} sceneIndex={editingImage.index} promptHash={`${editingImage.prompt_hash}:${editingImage.image_revision_id || "legacy"}`} status={editingImage.status} hasFile={Boolean(editingImage.file)} alt="Current scene image" aspectRatio="aspect-[9/16]" imgClassName="h-full w-full object-contain" /></div>
            <div className="flex flex-col gap-3">
              <label className="text-sm font-semibold text-slate-800" htmlFor="image-edit-feedback">What should change?</label>
              <textarea id="image-edit-feedback" value={feedback} onChange={(event) => setFeedback(event.target.value)} maxLength={2000} rows={7} placeholder="Keep everything the same, but…" className="w-full rounded-lg border border-slate-300 p-3 text-sm" />
              <div className="text-right text-xs text-slate-500">{feedback.length}/2000</div>
              <p className="text-xs text-slate-500">Only this image changes. The finished video and subtitles will need to be made again.</p>
              <details className="text-xs text-slate-600"><summary className="cursor-pointer">More options</summary><label className="mt-2 flex items-start gap-2"><input type="checkbox" checked={disableEditRetries} onChange={(event) => setDisableEditRetries(event.target.checked)} /><span>Try only once, even if it fails.</span></label></details>
              {dialogEditJob && ["queued", "running"].includes(dialogEditJob.status) && <p className="flex items-center gap-2 text-sm text-blue-700"><span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />{dialogEditJob.status === "queued" ? "Waiting to start" : "Changing the image. You can close this window."}</p>}
              {dialogEditJob?.status === "completed" && <p className="text-sm text-emerald-700">Done. Your new image is ready.</p>}
              {editError && <p role="alert" className="text-sm text-red-700">{editError}</p>}
              {dialogEditJob && ["dead_letter", "failed"].includes(dialogEditJob.status) && <p role="alert" className="text-sm text-red-700">{dialogEditJob.error || dialogEditJob.attempt_error || "Image edit failed. The current image is unchanged."}</p>}
              <div className="mt-auto flex justify-end gap-2"><button type="button" disabled={editSubmitting} onClick={() => { setEditing(null); setSubmittedEditJob(null); }} className="rounded-md border px-4 py-2 text-sm cursor-pointer disabled:cursor-not-allowed">{submittedEditJob ? "Close" : "Cancel"}</button><button type="button" disabled={editSubmitting || Boolean(dialogEditJob && ["queued", "running"].includes(dialogEditJob.status)) || !feedback.trim() || editsDisabled || Boolean(submittingBeat)} onClick={() => void submitEdit()} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50">{editSubmitting ? "Submitting…" : dialogEditJob && ["queued", "running"].includes(dialogEditJob.status) ? "Editing…" : "Edit Image"}</button></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
