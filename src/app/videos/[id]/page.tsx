"use client";

import { use, useEffect, useMemo, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AuthGuard } from "@/components/AuthGuard";
import { StepStepper } from "@/components/StepStepper";
import { StepDetailPanel } from "@/components/StepDetailPanel";
import { PublishDetailsNavItem, PublishDetailsPanel } from "@/components/PublishDetailsPanel";
import { VideoPlayer } from "@/components/VideoPlayer";
import { api, formatErrorMessage } from "@/lib/api";
import { isPipelineStepName } from "@/lib/types";
import { getCreativeDurationSummary } from "@/lib/creative-ui";
import { formatFullDateTime, shouldPollVideoJobs } from "@/lib/video-ui";
import { getVideoLengthLabel, getVideoPageState } from "@/lib/video-page-ui";
import { getScriptVersion, publishDetailsKey } from "@/lib/publish-details";
import { useVisualStyles } from "@/lib/useVisualStyles";
import {
  getVideoEffectiveStyleId,
  getVideoStyleDisplayName,
  getVideoStyleDescription,
  getStyleVisualMeta,
  isLegacyVideo,
} from "@/lib/visual-style-ui";
import { StyleMotifIcon } from "@/components/VisualStyleSelector";
import { ChangeVisualStyleModal } from "@/components/ChangeVisualStyleModal";
import { DeleteVideoDialog } from "@/components/DeleteVideoDialog";
import { parseAndValidateStoryboard } from "@/lib/storyboard";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function VideoDetailPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600" />
        </div>
      }
    >
      <VideoDetailPageInner params={params} />
    </Suspense>
  );
}

function VideoDetailPageInner({ params }: PageProps) {
  const resolvedParams = use(params);

  return (
    <AuthGuard>
      <VideoDetailContent videoId={resolvedParams.id} />
    </AuthGuard>
  );
}


function VideoDetailContent({ videoId }: { videoId: string }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [actionError, setActionError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isConfirmingFinishAll, setIsConfirmingFinishAll] = useState(false);
  const [isChangeStyleModalOpen, setIsChangeStyleModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleted, setIsDeleted] = useState(false);
  const [styleSuccessMessage, setStyleSuccessMessage] = useState<string | null>(null);

  // URL step param initialization:
  // On load: valid ?step= means follow mode is OFF; missing or invalid means follow mode is ON.
  const initialStepParam = searchParams.get("step");
  const isValidInitialStep = isPipelineStepName(initialStepParam);

  const [isFollowing, setIsFollowing] = useState<boolean>(() => !isValidInitialStep);
  const [selectedStepName, setSelectedStepName] = useState<string | null>(() =>
    isValidInitialStep ? initialStepParam : null
  );

  // URL query sync helpers
  const setStepInUrl = (stepName: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("step", stepName);
    window.history.replaceState(null, "", url.toString());
  };

  const removeStepFromUrl = () => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("step");
    window.history.replaceState(null, "", url.pathname + (url.search ? url.search : ""));
  };

  // TanStack Query with dynamic polling: poll every 2s ONLY while any step has status 'running'
  const {
    data: video,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["video", videoId],
    queryFn: () => api.videos.get(videoId),
    enabled: !isDeleted,
    refetchInterval: (query) => {
      const steps = query.state.data?.steps || [];
      const isAnyRunning = steps.some((s) => s.status === "running");
      return isAnyRunning ? 2000 : false;
    },
  });

  // Fetch parent channel details for backlink
  const channelId = video?.channel_id;
  const { data: channel } = useQuery({
    queryKey: ["channel", channelId],
    queryFn: () => api.channels.get(channelId!),
    enabled: Boolean(channelId),
  });

  // Fetch visual style presets from catalog
  const { data: catalogData } = useVisualStyles();
  const catalogStyles = catalogData?.styles || [];

  const invalidateVideoQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["video", videoId] });
    queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] });
    queryClient.invalidateQueries({ queryKey: ["video-audio", videoId] });
    queryClient.invalidateQueries({ queryKey: ["video-blob", videoId] });
    queryClient.invalidateQueries({ queryKey: ["video-subtitles", videoId] });
    queryClient.invalidateQueries({ queryKey: publishDetailsKey(videoId) });
  };

  // Poll background jobs while video pipeline has started and a job/step is active
  const hasStartedSteps = (video?.steps?.length ?? 0) > 0;
  const isAnyVideoStepRunning = (video?.steps ?? []).some((s) => s.status === "running");
  const { data: jobs, dataUpdatedAt: jobsUpdatedAt, isError: jobsPollingFailed } = useQuery({
    queryKey: ["video-jobs", videoId],
    queryFn: () => api.videos.listJobs(videoId),
    enabled: Boolean(videoId) && hasStartedSteps && !isDeleted,
    refetchInterval: (query) =>
      shouldPollVideoJobs(isAnyVideoStepRunning, query.state.data) ? 2000 : false,
  });

  // Track render and storyboard step transitions from running -> finished to refresh media/job queries immediately
  const renderStepStatus = video?.steps?.find((s) => s.name === "render")?.status;
  const prevRenderStatusRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const prev = prevRenderStatusRef.current;
    prevRenderStatusRef.current = renderStepStatus;
    if (prev === "running" && renderStepStatus && renderStepStatus !== "running") {
      queryClient.invalidateQueries({ queryKey: ["video-blob", videoId] });
      queryClient.invalidateQueries({ queryKey: ["video-subtitles", videoId] });
      queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] });
    }
  }, [renderStepStatus, queryClient, videoId]);

  const sbStepStatus = video?.steps?.find((s) => s.name === "storyboard")?.status;
  const prevSbStatusRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const prev = prevSbStatusRef.current;
    prevSbStatusRef.current = sbStepStatus;
    if (prev === "running" && sbStepStatus && sbStepStatus !== "running") {
      queryClient.invalidateQueries({ queryKey: ["video-jobs", videoId] });
      queryClient.invalidateQueries({ queryKey: ["video-blob", videoId] });
    }
  }, [sbStepStatus, queryClient, videoId]);

  // Mutations
  const startMutation = useMutation({
    // /start only creates the steps, so run the first one in the same click.
    mutationFn: async () => {
      await api.videos.start(videoId);
      await api.videos.next(videoId);
    },
    onSuccess: () => setActionError(null),
    onError: (err) => setActionError(formatErrorMessage(err)),
    onSettled: invalidateVideoQueries,
  });

  const nextMutation = useMutation({
    mutationFn: () => api.videos.next(videoId),
    onSuccess: () => {
      setActionError(null);
      invalidateVideoQueries();
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  const runAllMutation = useMutation({
    // The backend refuses to run while a step waits for approval, so approve it first.
    mutationFn: async (approveStepName: string | null) => {
      if (approveStepName) await api.videos.approveStep(videoId, approveStepName, false);
      await api.videos.runAll(videoId);
    },
    onSuccess: () => setActionError(null),
    onError: (err) => setActionError(formatErrorMessage(err)),
    onSettled: () => {
      setIsConfirmingFinishAll(false);
      invalidateVideoQueries();
    },
  });

  const rerunMutation = useMutation({
    mutationFn: async ({ stepName, prompt }: { stepName: string; prompt?: string }) => {
      await api.videos.rerunStep(videoId, stepName, prompt);
      // The backend rerun endpoint resets the stage; /next creates the single generation job.
      if (stepName === "creative") await api.videos.next(videoId);
    },
    onSuccess: () => {
      setActionError(null);
      invalidateVideoQueries();
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  const approveMutation = useMutation({
    mutationFn: ({ stepName, autoAdvance }: { stepName: string; autoAdvance?: boolean }) =>
      api.videos.approveStep(videoId, stepName, autoAdvance),
    onSuccess: () => {
      setActionError(null);
      invalidateVideoQueries();
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  const updateContentMutation = useMutation({
    mutationFn: ({
      stepName,
      output,
      summary,
    }: {
      stepName: string;
      output: Record<string, unknown>;
      summary?: string;
    }) => api.videos.updateStepContent(videoId, stepName, output, summary),
    onSuccess: () => {
      setActionError(null);
      invalidateVideoQueries();
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  const rollbackMutation = useMutation({
    mutationFn: ({ stepName, version }: { stepName: string; version: number }) =>
      api.videos.rollbackStep(videoId, stepName, version),
    onSuccess: () => {
      setActionError(null);
      invalidateVideoQueries();
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  // Step calculations
  const steps = useMemo(() => video?.steps || [], [video?.steps]);
  const sortedSteps = [...steps].sort((a, b) => a.position - b.position);
  const isAnyRunning = steps.some((s) => s.status === "running");
  const hasStarted = steps.length > 0;

  // "Current step" = first step that is not done; if all are done, the last step
  const currentStep = sortedSteps.find((s) => s.status !== "done") || sortedSteps[sortedSteps.length - 1];
  const currentStepName = currentStep?.name || "creative";

  // Derive shownStep without useEffect:
  // shownStep = isFollowing ? currentStep.name : selectedStepName
  const shownStepName = isFollowing ? currentStepName : (selectedStepName || currentStepName);
  const selectedStep =
    sortedSteps.find((s) => s.name === shownStepName) || currentStep || sortedSteps[0];

  // Visual style metadata resolution
  const effectiveStyleId = video ? getVideoEffectiveStyleId(video) : "legacy_default";
  const isLegacy = video ? isLegacyVideo(video) : false;
  const styleDisplayName = video
    ? getVideoStyleDisplayName(video, catalogStyles)
    : "Legacy Default — Clean 3D Studio";
  const styleDescription = video
    ? getVideoStyleDescription(video, catalogStyles)
    : "";
  const styleMeta = getStyleVisualMeta(effectiveStyleId);
  const hasSnapshot = Boolean(video?.visual_style_snapshot);

  // Duration Lifecycle: the unified package's metadata is the narration estimate authority.
  const renderStep = sortedSteps.find((s) => s.name === "render");
  const voiceoverStep = sortedSteps.find((s) => s.name === "voiceover");

  const requestedMode = video?.duration_mode || "auto";
  const requestedTargetDuration = video?.target_duration;
  const durationSummary = getCreativeDurationSummary(
    sortedSteps,
    requestedMode,
    requestedTargetDuration ?? null
  );
  const resolvedTargetDuration = durationSummary.resolvedTarget;
  const estimatedNarrationDuration = durationSummary.estimatedNarration;
  const creativeStatus = durationSummary.creativeStatus;

  // Actual Generated Duration (Render or Voiceover)
  const isRenderDone = renderStep?.status === "done";
  const renderOutput = renderStep?.output as Record<string, unknown> | null | undefined;
  const renderDataObj = (renderOutput?.render || renderOutput) as Record<string, unknown> | null | undefined;
  const actualRenderDuration =
    isRenderDone && typeof renderDataObj?.duration_seconds === "number"
      ? (renderDataObj.duration_seconds as number)
      : null;

  const isVoiceoverDone = voiceoverStep?.status === "done";
  const voOutput = voiceoverStep?.output as Record<string, unknown> | null | undefined;
  const voData = (voOutput?.voiceover || voOutput) as Record<string, unknown> | null | undefined;
  const actualVoiceoverDuration =
    isVoiceoverDone && typeof voData?.total_duration_seconds === "number"
      ? (voData.total_duration_seconds as number)
      : null;

  // Check if storyboard has missing, empty, or malformed visual beats / audio intentions
  // or if the sound direction changed in Characters & World
  const isStoryboardInvalid = useMemo(() => {
    const sbStep = steps.find((s) => s.name?.toLowerCase() === "storyboard");
    if (!sbStep?.output) return false;
    const validated = parseAndValidateStoryboard(sbStep.output);
    return Boolean(validated && !validated.isValid);
  }, [steps]);

  const isStoryboardAudioDirectionStale = useMemo(() => {
    const sbStep = steps.find((s) => s.name?.toLowerCase() === "storyboard");
    const out = sbStep?.output as Record<string, unknown> | undefined;
    const meta = out?.meta as Record<string, unknown> | undefined;
    return Boolean(meta?.audio_direction_stale);
  }, [steps]);

  const sbStepPosition = steps.find((s) => s.name?.toLowerCase() === "storyboard")?.position ?? 99;
  const isBlockedByInvalidStoryboard =
    (isStoryboardInvalid || isStoryboardAudioDirectionStale) &&
    Boolean(
      currentStep &&
        ((currentStep.name?.toLowerCase() === "storyboard" &&
          currentStep.status === "awaiting_approval") ||
          currentStep.position > sbStepPosition)
    );

  // Selection handlers. The right side shows one thing at a time, starting from its top.
  const showInMain = (view: "step" | "publish" | "video") => {
    setIsPublishOpen(view === "publish");
    setIsPreviewExpanded(view === "video");
    const main = mainRef.current;
    if (main && main.getBoundingClientRect().top < 0) main.scrollIntoView();
  };

  const handleGoToCurrent = () => {
    setIsFollowing(true);
    setSelectedStepName(null);
    removeStepFromUrl();
    showInMain("step");
  };

  const handleSelectStep = (stepName: string) => {
    // Opening the current step also follows the video to the next step later.
    if (stepName === currentStepName) {
      handleGoToCurrent();
      return;
    }
    setIsFollowing(false);
    setSelectedStepName(stepName);
    setStepInUrl(stepName);
    showInMain("step");
  };

  // File download handler (uses the same canonical captioned MP4 as VideoPlayer)
  const handleDownload = async () => {
    setActionError(null);
    setDownloading(true);
    try {
      const { blob, filename } = await api.videos.downloadBlob(videoId, true);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setActionError(formatErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  const isBusy =
    startMutation.isPending ||
    nextMutation.isPending ||
    runAllMutation.isPending ||
    approveMutation.isPending ||
    rerunMutation.isPending;

  // The one thing the user should do now
  const pageState = getVideoPageState({
    steps: sortedSteps,
    isSoundPlanOutdated: isStoryboardAudioDirectionStale,
    isStoryboardBlocked: isBlockedByInvalidStoryboard,
  });
  const isVideoReady = video?.status === "completed" && !isStoryboardAudioDirectionStale;
  const isWatching = isVideoReady && isPreviewExpanded;
  const stepsLeft = sortedSteps.filter((s) => s.status !== "done").length;
  const canFinishAll =
    ["check", "next", "outdated", "failed"].includes(pageState.kind) &&
    stepsLeft > (pageState.kind === "check" ? 1 : 0);
  const lengthLabel = getVideoLengthLabel({
    actualSeconds: actualRenderDuration ?? actualVoiceoverDuration,
    estimatedSeconds: estimatedNarrationDuration ?? resolvedTargetDuration,
    requestedSeconds: requestedMode === "manual" ? requestedTargetDuration ?? null : null,
  });

  const opensStoryboard = pageState.kind === "sound_outdated" || pageState.kind === "storyboard_broken";
  const isAlreadyOpen = opensStoryboard && shownStepName === "storyboard";

  const handleMainAction = () => {
    if (opensStoryboard) {
      handleSelectStep("storyboard");
      return;
    }
    if (pageState.kind === "not_started") {
      startMutation.mutate();
    } else if (pageState.kind === "check" && currentStep) {
      approveMutation.mutate({ stepName: currentStep.name, autoAdvance: true });
    } else {
      nextMutation.mutate();
    }
    handleGoToCurrent();
  };

  if (isDeleted) {
    return <p className="py-16 text-center text-sm text-slate-600">Video deleted. Going back to your channel...</p>;
  }

  return (
    <div className="space-y-3">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <Link href="/channels" className="hover:text-indigo-600 transition">
          Channels
        </Link>
        <span>/</span>
        {channel ? (
          <Link
            href={`/channels/${channel.id}`}
            className="hover:text-indigo-600 transition truncate max-w-xs"
          >
            {channel.name}
          </Link>
        ) : (
          <span>Channel</span>
        )}
      </div>

      {/* Main Error Alert */}
      {(error || actionError) && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700 flex items-start justify-between gap-2 shadow-2xs">
          <span>{formatErrorMessage(error || actionError)}</span>
          {actionError && (
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-red-400 hover:text-red-600 font-bold cursor-pointer"
            >
              &times;
            </button>
          )}
        </div>
      )}

      {/* Style Update Success Notification */}
      {styleSuccessMessage && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-800 flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="text-emerald-600 font-bold">✓</span>
            <span>{styleSuccessMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStyleSuccessMessage(null)}
            className="text-emerald-500 hover:text-emerald-700 font-bold cursor-pointer"
          >
            &times;
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-4">
          <div className="h-32 bg-white rounded-xl border border-slate-200 p-6 animate-pulse" />
          <div className="h-64 bg-white rounded-xl border border-slate-200 p-6 animate-pulse" />
        </div>
      )}

      {video && (
        <>
          {/* Title, look and length, with the less used buttons on the right */}
          <div className="pb-2">
            <div className="flex items-start justify-between gap-6">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-0.5">
                <h1 className="text-xl font-bold leading-snug tracking-tight text-slate-900">{video.topic}</h1>
                <p className="text-sm text-slate-500">{lengthLabel}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDetailsOpen((prev) => !prev)}
                  aria-expanded={isDetailsOpen}
                  aria-controls="video-details"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                >
                  {isDetailsOpen ? "Hide details ▴" : "Style & details ▾"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsDeleteDialogOpen(true)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
            {isDetailsOpen && (
              <div
                id="video-details"
                data-testid="video-details"
                className="mt-3 space-y-4 rounded-xl border border-slate-200 bg-white p-4 text-sm"
              >
                {video.description && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500">What you asked for</h3>
                    <p className="mt-1 max-w-3xl whitespace-pre-line leading-relaxed text-slate-800">
                      {video.description}
                    </p>
                  </div>
                )}
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-gradient-to-br ${styleMeta.gradientClass} ${styleMeta.accentBorderClass}`}
                  >
                    <StyleMotifIcon iconName={styleMeta.iconName} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-slate-800">
                      <span className="text-slate-500">Visual Style:</span> {styleDisplayName}
                      <span className="text-slate-500">
                        {" "}
                        ({styleMeta.badgeLabel}
                        {isLegacy ? ", older default style" : ""}
                        {hasSnapshot ? `, version ${video.visual_style_version || 1}` : ""})
                      </span>
                    </p>
                    {styleDescription && <p className="text-xs text-slate-500">{styleDescription}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStyleSuccessMessage(null);
                      setIsChangeStyleModalOpen(true);
                    }}
                    disabled={isAnyRunning}
                    title={isAnyRunning ? "Wait until the current step is finished" : "Change how the video looks"}
                    className="ml-auto shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Change Style
                  </button>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  {[
                    ["Created", formatFullDateTime(video.created_at)],
                    [
                      "Length you asked for",
                      requestedMode === "auto" ? "Automatic" : `${requestedTargetDuration ?? 60}s`,
                    ],
                    [
                      "Planned length",
                      resolvedTargetDuration !== null
                        ? `${resolvedTargetDuration}s`
                        : creativeStatus === "stale"
                        ? "Creative must be made again"
                        : "Known after the Creative step",
                    ],
                    [
                      "Expected voice length",
                      estimatedNarrationDuration !== null ? `${Math.round(estimatedNarrationDuration)}s` : "Not known yet",
                    ],
                    [
                      "Real voice length",
                      actualVoiceoverDuration !== null ? `${actualVoiceoverDuration.toFixed(1)}s` : "Not made yet",
                    ],
                    [
                      "Real video length",
                      actualRenderDuration !== null ? `${actualRenderDuration.toFixed(1)}s` : "Not made yet",
                    ],
                  ].map(([name, value]) => (
                    <div key={name}>
                      <dt className="text-slate-500">{name}</dt>
                      <dd className="font-medium text-slate-800">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <div className={hasStarted ? "grid items-start gap-5 md:grid-cols-[15rem_minmax(0,1fr)]" : ""}>
            {/* Left side: what to do now, then the steps. It stays in view while the right side scrolls. */}
            <aside
              className={
                hasStarted
                  ? "space-y-3 md:sticky md:top-20 md:max-h-[calc(100vh-6rem)] md:overflow-y-auto"
                  : "mx-auto max-w-md pt-10"
              }
            >
              <div
                className={`rounded-2xl border p-4 ${
                  pageState.kind === "failed"
                    ? "border-red-200 bg-red-50"
                    : pageState.kind === "ready"
                    ? "border-emerald-200 bg-emerald-50"
                    : ["sound_outdated", "storyboard_broken", "outdated"].includes(pageState.kind)
                    ? "border-amber-200 bg-amber-50"
                    : "border-indigo-200 bg-indigo-50"
                }`}
                data-testid="what-to-do-now"
                data-kind={pageState.kind}
              >
                <div role="status">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    {pageState.kind === "working" && (
                      <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
                    )}
                    {pageState.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">{pageState.text}</p>
                </div>

                {isVideoReady && (
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => showInMain(isWatching ? "step" : "video")}
                      className="flex-1 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 cursor-pointer"
                    >
                      {isWatching ? "Hide video" : "▶ Watch"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={downloading}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                    >
                      {downloading ? "Preparing..." : "Download"}
                    </button>
                  </div>
                )}
                {pageState.button && !isAlreadyOpen && (
                  <button
                    type="button"
                    onClick={handleMainAction}
                    disabled={isBusy || (isBlockedByInvalidStoryboard && !opensStoryboard)}
                    className="mt-3 w-full rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    data-testid="main-action-button"
                  >
                    {isBusy ? "Please wait..." : pageState.button}
                  </button>
                )}

                {canFinishAll && (
                  <div className="mt-3 border-t border-slate-900/10 pt-3">
                    {isConfirmingFinishAll ? (
                      <div className="space-y-2" data-testid="finish-all-confirm">
                        <p className="text-xs text-slate-800">
                          {pageState.kind === "check" ? "This approves this step and makes" : "This makes"} everything
                          that is left, without stopping for you to check. Are you sure?
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            runAllMutation.mutate(pageState.kind === "check" ? pageState.stepName : null)
                          }
                          disabled={isBusy}
                          className="rounded-lg bg-slate-800 mr-3 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 cursor-pointer disabled:opacity-50"
                        >
                          {runAllMutation.isPending ? "Starting..." : "Yes, finish everything"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsConfirmingFinishAll(false)}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-start gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsConfirmingFinishAll(true)}
                          disabled={isBusy}
                          className="text-left text-xs font-semibold text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          Finish everything for me
                        </button>
                        {pageState.kind === "check" && currentStep && (
                          <button
                            type="button"
                            onClick={() => approveMutation.mutate({ stepName: currentStep.name, autoAdvance: false })}
                            disabled={isBusy}
                            className="text-left text-xs font-semibold text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Approve, but don&apos;t continue
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {hasStarted && (
                <div className="rounded-2xl border border-slate-200 bg-white p-2">
                  <StepStepper
                    steps={sortedSteps}
                    shownStepName={isPublishOpen || isWatching ? null : shownStepName}
                    onSelectStep={handleSelectStep}
                  />
                  <PublishDetailsNavItem
                    videoId={videoId}
                    scriptVersion={getScriptVersion(sortedSteps)}
                    isOpen={isPublishOpen}
                    onOpen={() => showInMain("publish")}
                  />
                </div>
              )}
            </aside>

            {/* Right side: the one thing that is open */}
            {hasStarted && (
              <div ref={mainRef} className="min-w-0 scroll-mt-20">
                {isWatching ? (
                  <div className="flex justify-center rounded-2xl border border-slate-200 bg-white p-5">
                    <VideoPlayer videoId={videoId} topic={video.topic} className="w-full" showDownloadButton={false} />
                  </div>
                ) : isPublishOpen ? (
                  <PublishDetailsPanel videoId={videoId} scriptVersion={getScriptVersion(sortedSteps)} />
                ) : (
                  selectedStep && (
                    <StepDetailPanel
                      step={selectedStep}
                      allSteps={sortedSteps}
                      isAnyRunning={isAnyRunning}
                      jobs={jobs ?? []}
                      jobsUpdatedAt={jobsUpdatedAt}
                      jobsPollingFailed={jobsPollingFailed}
                      videoId={videoId}
                      topic={video.topic}
                      isExplainedAbove={pageState.stepName === selectedStep.name}
                      visualStyleSnapshot={video.visual_style_snapshot}
                      durationMode={video.duration_mode}
                      targetDuration={video.target_duration}
                      onRerun={async (stepName, prompt) => {
                        await rerunMutation.mutateAsync({ stepName, prompt });
                      }}
                      onApprove={async (stepName, autoAdvance) => {
                        await approveMutation.mutateAsync({ stepName, autoAdvance });
                      }}
                      onUpdateContent={async (stepName, output, summary) => {
                        await updateContentMutation.mutateAsync({ stepName, output, summary });
                      }}
                      onRollback={async (stepName, version) => {
                        await rollbackMutation.mutateAsync({ stepName, version });
                      }}
                      onTriggerStandardRender={async () => {
                        const rStep = sortedSteps.find((s) => s.name === "render");
                        if (rStep && rStep.status !== "pending" && rStep.status !== "stale") {
                          await rerunMutation.mutateAsync({ stepName: "render" });
                        }
                        await nextMutation.mutateAsync();
                      }}
                    />
                  )
                )}
              </div>
            )}
          </div>

          {isDeleteDialogOpen && (
            <DeleteVideoDialog
              video={video}
              onClose={() => setIsDeleteDialogOpen(false)}
              onDeleted={() => {
                setIsDeleted(true);
                router.replace(`/channels/${video.channel_id}`);
              }}
            />
          )}

          {/* Change Visual Style Modal */}
          {video && isChangeStyleModalOpen && (
            <ChangeVisualStyleModal
              video={video}
              isOpen={isChangeStyleModalOpen}
              onClose={() => setIsChangeStyleModalOpen(false)}
              onSuccess={(updatedVideo) => {
                const newName = getVideoStyleDisplayName(updatedVideo, catalogStyles);
                setStyleSuccessMessage(
                  `The style is now "${newName}". The steps that use it need to be made again.`
                );
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
