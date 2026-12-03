"use client";

import { use, useEffect, useMemo, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AuthGuard } from "@/components/AuthGuard";
import { StepStepper } from "@/components/StepStepper";
import { StepDetailPanel } from "@/components/StepDetailPanel";
import { VideoPlayer } from "@/components/VideoPlayer";
import { api, formatErrorMessage } from "@/lib/api";
import { PIPELINE_STEP_NAMES, type PipelineStepName } from "@/lib/types";
import { getVideoStatusConfig, formatFullDateTime } from "@/lib/video-ui";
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
  const searchParams = useSearchParams();
  const [actionError, setActionError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [isChangeStyleModalOpen, setIsChangeStyleModalOpen] = useState(false);
  const [styleSuccessMessage, setStyleSuccessMessage] = useState<string | null>(null);

  // URL step param initialization:
  // On load: valid ?step= means follow mode is OFF; missing or invalid means follow mode is ON.
  const initialStepParam = searchParams.get("step");
  const isValidInitialStep = Boolean(
    initialStepParam && PIPELINE_STEP_NAMES.includes(initialStepParam as PipelineStepName)
  );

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
  };

  // Poll background jobs while video pipeline has started and a job/step is active
  const hasStartedSteps = (video?.steps?.length ?? 0) > 0;
  const isAnyVideoStepRunning = (video?.steps ?? []).some((s) => s.status === "running");
  const { data: jobs } = useQuery({
    queryKey: ["video-jobs", videoId],
    queryFn: () => api.videos.listJobs(videoId),
    enabled: Boolean(videoId) && hasStartedSteps,
    refetchInterval: isAnyVideoStepRunning ? 2000 : false,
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
    mutationFn: () => api.videos.start(videoId),
    onSuccess: () => {
      setActionError(null);
      invalidateVideoQueries();
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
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
    mutationFn: () => api.videos.runAll(videoId),
    onSuccess: () => {
      setActionError(null);
      invalidateVideoQueries();
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  const rerunMutation = useMutation({
    mutationFn: ({ stepName, prompt }: { stepName: string; prompt?: string }) =>
      api.videos.rerunStep(videoId, stepName, prompt),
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
  const allDone = steps.length > 0 && steps.every((s) => s.status === "done");
  const hasStarted = steps.length > 0;

  // "Current step" = first step that is not done; if all are done, the last step
  const currentStep = sortedSteps.find((s) => s.status !== "done") || sortedSteps[sortedSteps.length - 1];
  const currentStepName = currentStep?.name || "script";

  // Derive shownStep without useEffect:
  // shownStep = isFollowing ? currentStep.name : selectedStepName
  const shownStepName = isFollowing ? currentStepName : (selectedStepName || currentStepName);
  const selectedStep =
    sortedSteps.find((s) => s.name === shownStepName) || currentStep || sortedSteps[0];

  // Check if any step in pipeline has failed
  const failedStep = sortedSteps.find((s) => s.status === "failed");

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

  // Duration Lifecycle breakdown
  const cdStep = sortedSteps.find((s) => s.name === "creative_direction");
  const storyboardStep = sortedSteps.find((s) => s.name === "storyboard");
  const renderStep = sortedSteps.find((s) => s.name === "render");
  const voiceoverStep = sortedSteps.find((s) => s.name === "voiceover");

  const requestedMode = video?.duration_mode || "auto";
  const requestedTargetDuration = video?.target_duration;

  // Resolved Target Duration: only authoritative if CD is done and not stale
  const isCdAuthoritative = cdStep?.status === "done";
  const cdOutput = cdStep?.output as Record<string, unknown> | null | undefined;
  const cdData = (cdOutput?.creative_direction || cdOutput) as Record<string, unknown> | null | undefined;
  const resolvedTargetDuration =
    isCdAuthoritative && typeof cdData?.resolved_target_duration === "number"
      ? (cdData.resolved_target_duration as number)
      : isCdAuthoritative && typeof cdData?.recommended_duration_seconds === "number"
      ? (cdData.recommended_duration_seconds as number)
      : null;

  // Estimated Narration Duration (from Storyboard)
  const isStoryboardDone = storyboardStep?.status === "done";
  const sbOutput = storyboardStep?.output as Record<string, unknown> | null | undefined;
  const sbData = (sbOutput?.storyboard || sbOutput) as Record<string, unknown> | null | undefined;
  const estimatedNarrationDuration =
    isStoryboardDone && typeof sbData?.total_seconds === "number"
      ? (sbData.total_seconds as number)
      : null;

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

  // Determine label for main pipeline button (Next step, Retry step, or Approve & Next)
  const isNextStepFailed = currentStep?.status === "failed";
  const isNextStepAwaitingApproval = currentStep?.status === "awaiting_approval";
  const nextButtonLabel = isNextStepFailed
    ? "Retry step"
    : isNextStepAwaitingApproval
    ? "Approve & Next →"
    : "Next step";

  // Check if storyboard has missing, empty, or malformed visual beats / audio intentions
  // or if Video Bible audio direction changed (audio_direction_stale)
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

  // Selection handlers
  const handleSelectStep = (stepName: string) => {
    setIsFollowing(false);
    setSelectedStepName(stepName);
    setStepInUrl(stepName);
  };

  const handleGoToCurrent = () => {
    setIsFollowing(true);
    setSelectedStepName(null);
    removeStepFromUrl();
  };

  const handleSelectFailedStep = (failedStepName: string) => {
    setIsFollowing(false);
    setSelectedStepName(failedStepName);
    setStepInUrl(failedStepName);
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
    rerunMutation.isPending;

  return (
    <div className="space-y-6">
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
        <span>/</span>
        <span className="text-slate-800 font-semibold truncate max-w-md">
          {video?.topic || "Video Pipeline"}
        </span>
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
          {/* Header Card with Whole-Pipeline Controls */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="p-5 sm:p-6">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5 mb-2.5">
                    {(() => {
                      const cfg = getVideoStatusConfig(video.status);
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${cfg.badgeClass}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${cfg.dotColor} ${
                              cfg.isAnimated ? "animate-ping" : ""
                            }`}
                          />
                          {video.status.replace("_", " ")}
                        </span>
                      );
                    })()}
                    <span className="text-xs text-slate-400">
                      Created {formatFullDateTime(video.created_at)}
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug tracking-tight">
                    {video.topic}
                  </h1>

                  {video.description && (
                    <div className="mt-2.5 max-w-3xl">
                      <p
                        className={`text-xs sm:text-sm text-slate-600 leading-relaxed transition-all ${
                          isDescriptionExpanded ? "whitespace-pre-line" : "line-clamp-2"
                        }`}
                      >
                        {video.description}
                      </p>
                      {video.description.length > 120 && (
                        <button
                          type="button"
                          onClick={() => setIsDescriptionExpanded((prev) => !prev)}
                          className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition cursor-pointer"
                        >
                          <span>{isDescriptionExpanded ? "Show less ▴" : "Show full brief ▾"}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Visual Style Indicator & Change Action */}
                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg bg-gradient-to-br ${styleMeta.gradientClass} border ${styleMeta.accentBorderClass} flex items-center justify-center shrink-0 shadow-2xs`}
                      >
                        <StyleMotifIcon iconName={styleMeta.iconName} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                            Visual Style:
                          </span>
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {styleDisplayName}
                          </span>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold border ${styleMeta.badgeClass}`}
                          >
                            {styleMeta.badgeLabel}
                          </span>
                          {isLegacy && (
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              Legacy Default
                            </span>
                          )}
                          {hasSnapshot && (
                            <span
                              className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-mono font-medium bg-slate-100 text-slate-600 border border-slate-200"
                              title="Authoritative frozen style snapshot applied to this video"
                            >
                              v{video.visual_style_version || 1} frozen
                            </span>
                          )}
                        </div>
                        {styleDescription && (
                          <p className="text-[11px] text-slate-500 truncate max-w-xl mt-0.5 hidden sm:block">
                            {styleDescription}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setStyleSuccessMessage(null);
                        setIsChangeStyleModalOpen(true);
                      }}
                      disabled={isAnyRunning}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition shadow-2xs hover:border-slate-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      title={
                        isAnyRunning
                          ? "Cannot change visual style while a step is executing"
                          : "Change visual style preset for this video"
                      }
                    >
                      <span>🎨</span>
                      <span>Change Style</span>
                    </button>
                  </div>

                  {/* Storytelling Duration Lifecycle Ribbon */}
                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <span>⏱</span> Duration:
                    </span>

                    {/* 1. Requested */}
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200"
                      title="Requested storytelling target"
                    >
                      <span className="text-slate-400 text-[10px] uppercase font-bold">Requested:</span>
                      <span className="font-semibold">
                        {requestedMode === "auto"
                          ? "Auto (AI-determined)"
                          : `${requestedTargetDuration ?? 60}s (Manual)`}
                      </span>
                    </span>

                    {/* Arrow separator */}
                    <span className="text-slate-300 font-bold">&rarr;</span>

                    {/* 2. Resolved Target */}
                    {resolvedTargetDuration !== null ? (
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"
                        title="AI resolved storytelling target based on topic depth and pacing"
                      >
                        <span className="text-indigo-400 text-[10px] uppercase font-bold">Target:</span>
                        <span className="font-mono">{resolvedTargetDuration}s</span>
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-400 border border-slate-200 border-dashed"
                        title={
                          cdStep?.status === "stale"
                            ? "Creative Direction output is stale and awaiting rerun"
                            : cdStep?.status === "running"
                            ? "Resolving storytelling target in Creative Direction..."
                            : "Target will be resolved once Creative Direction runs"
                        }
                      >
                        <span className="text-[10px] uppercase">Target:</span>
                        <span>
                          {cdStep?.status === "stale"
                            ? "Pending Rerun"
                            : cdStep?.status === "running"
                            ? "Resolving..."
                            : "Awaiting CD"}
                        </span>
                      </span>
                    )}

                    {/* 3. Estimated Narration (if available) */}
                    {estimatedNarrationDuration !== null && (
                      <>
                        <span className="text-slate-300 font-bold">&rarr;</span>
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200"
                          title="Estimated narration duration from Storyboard scene timings"
                        >
                          <span className="text-purple-400 text-[10px] uppercase font-bold">Est Script:</span>
                          <span className="font-mono">{Math.round(estimatedNarrationDuration)}s</span>
                        </span>
                      </>
                    )}

                    {/* 4. Actual Final Render or Voiceover */}
                    {(actualRenderDuration !== null || actualVoiceoverDuration !== null) && (
                      <>
                        <span className="text-slate-300 font-bold">&rarr;</span>
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs"
                          title={
                            actualRenderDuration !== null
                              ? "Actual rendered video duration"
                              : "Actual generated voiceover audio duration"
                          }
                        >
                          <span className="text-emerald-500 text-[10px] uppercase font-bold">
                            {actualRenderDuration !== null ? "Rendered Video:" : "Voiceover Audio:"}
                          </span>
                          <span className="font-mono">
                            {(actualRenderDuration ?? actualVoiceoverDuration)?.toFixed(1)}s
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Completed Video Actions in Header */}
                {video.status === "completed" && !isStoryboardAudioDirectionStale && (
                  <div className="shrink-0 flex flex-wrap items-center gap-2 self-start pt-1">
                    <button
                      type="button"
                      onClick={() => setIsPreviewExpanded((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold text-xs shadow-xs transition cursor-pointer ${
                        isPreviewExpanded
                          ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300/80"
                          : "bg-indigo-600 hover:bg-indigo-700 text-white"
                      }`}
                    >
                      <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                        {isPreviewExpanded ? (
                          <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                        ) : (
                          <path d="M8 5v14l11-7z" />
                        )}
                      </svg>
                      <span>{isPreviewExpanded ? "Hide Video Preview" : "Watch Video Preview"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={downloading}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition disabled:opacity-50 cursor-pointer"
                    >
                      <span>📥</span>
                      <span>{downloading ? "Preparing..." : "Download MP4"}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Pipeline Action Controls Footer */}
            <div className="bg-slate-50/70 px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-slate-500 font-medium">
                {isAnyRunning ? (
                  <span className="inline-flex items-center gap-2 text-indigo-600 font-semibold">
                    <span className="h-2 w-2 rounded-full bg-indigo-600 animate-ping" />
                    Pipeline step is actively executing... (live polling every 2s)
                  </span>
                ) : allDone ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                    <span className="text-emerald-500 text-sm">✓</span>
                    All 6 pipeline steps completed successfully
                  </span>
                ) : hasStarted ? (
                  <span>
                    Ready for next execution:{" "}
                    <strong className="text-slate-800 capitalize">
                      {currentStep?.name || "None"}
                    </strong>
                  </span>
                ) : (
                  <span>Pipeline not started yet. Press Start below to initialize steps.</span>
                )}
              </div>

              {/* Action Buttons: Only shown if pipeline has active remaining steps */}
              {!allDone && (
                <div className="flex items-center gap-2">
                  {!hasStarted ? (
                    <button
                      type="button"
                      onClick={() => startMutation.mutate()}
                      disabled={isBusy}
                      className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      {startMutation.isPending ? "Starting..." : "Start Pipeline"}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (isBlockedByInvalidStoryboard) return;
                          if (isNextStepAwaitingApproval && currentStep) {
                            approveMutation.mutate({ stepName: currentStep.name, autoAdvance: true });
                          } else {
                            nextMutation.mutate();
                          }
                        }}
                        disabled={isAnyRunning || allDone || isBusy || isBlockedByInvalidStoryboard}
                        title={
                          isStoryboardAudioDirectionStale
                            ? "Audio direction changed (audio_direction_stale). Regenerate the AI Audio Plan on the Storyboard step before proceeding."
                            : isBlockedByInvalidStoryboard
                            ? "Cannot approve or proceed: Storyboard contains malformed visual beats and must be regenerated."
                            : undefined
                        }
                        className={`px-3.5 py-1.5 rounded-lg font-semibold text-xs transition shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                          isNextStepFailed
                            ? "bg-amber-600 hover:bg-amber-700 text-white"
                            : "bg-indigo-600 hover:bg-indigo-700 text-white"
                        }`}
                      >
                        {nextMutation.isPending ? "Running..." : nextButtonLabel}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isBlockedByInvalidStoryboard) return;
                          runAllMutation.mutate();
                        }}
                        disabled={isAnyRunning || allDone || isBusy || isBlockedByInvalidStoryboard}
                        title={
                          isStoryboardAudioDirectionStale
                            ? "Audio direction changed (audio_direction_stale). Regenerate the AI Audio Plan on the Storyboard step before proceeding."
                            : isBlockedByInvalidStoryboard
                            ? "Cannot proceed: Storyboard contains malformed visual beats and must be regenerated."
                            : undefined
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs transition shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {runAllMutation.isPending ? "Running all..." : "Run All Steps"}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Video Preview Hero when Completed & Expanded */}
          {video.status === "completed" && !isStoryboardAudioDirectionStale && isPreviewExpanded && (
            <div className="rounded-2xl border border-indigo-200 bg-gradient-to-b from-indigo-50/60 to-white p-6 shadow-xs flex flex-col items-center">
              <div className="w-full max-w-xl flex items-center justify-between pb-3 mb-5 border-b border-indigo-100">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🎉</span>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">
                      Full Short Video Ready
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Stitched 1080x1920 vertical video with Kokoro audio, AI visuals &amp; burned-in captions (final_video_captioned.mp4).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPreviewExpanded(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 font-medium px-2 py-1 rounded hover:bg-indigo-100/50 transition cursor-pointer"
                >
                  Hide preview &times;
                </button>
              </div>

              <VideoPlayer
                videoId={videoId}
                topic={video.topic}
                showDownloadButton={true}
              />
            </div>
          )}

          {/* Failed-Step Error Summary Banner (Above Stepper) */}
          {failedStep && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-2xs">
              <div className="flex items-start gap-2.5">
                <span className="text-base text-red-600 font-bold">⚠️</span>
                <div>
                  <span className="font-bold text-red-950">Step execution failed: </span>
                  <span>
                    Step <strong className="capitalize">&ldquo;{failedStep.name}&rdquo;</strong> encountered an error
                    {failedStep.error ? `: ${failedStep.error}` : "."}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSelectFailedStep(failedStep.name)}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs transition cursor-pointer self-start sm:self-center"
              >
                View failed step &rarr;
              </button>
            </div>
          )}

          {/* Pipeline Stepper & Single Detail Panel */}
          {!hasStarted ? (
            <div className="text-center py-14 px-4 bg-white rounded-2xl border border-dashed border-slate-300">
              <div className="text-3xl mb-3">⚙️</div>
              <h3 className="text-base font-semibold text-slate-900">Pipeline not yet initialized</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                Click the Start button to create the 6 pipeline steps (Script, Storyboard, Images, Voiceover, Render, Subtitles).
              </p>
              <button
                type="button"
                onClick={() => startMutation.mutate()}
                disabled={isBusy}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition cursor-pointer"
              >
                {startMutation.isPending ? "Initializing..." : "Start Pipeline"}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Stepper Navigation */}
              <StepStepper
                steps={sortedSteps}
                shownStepName={shownStepName}
                currentStepName={currentStepName}
                onSelectStep={handleSelectStep}
                onGoToCurrent={handleGoToCurrent}
              />

              {/* Single Detail Panel for Selected Step */}
              {selectedStep && (
                <StepDetailPanel
                  step={selectedStep}
                  allSteps={sortedSteps}
                  isAnyRunning={isAnyRunning}
                  jobs={jobs ?? []}
                  videoId={videoId}
                  topic={video.topic}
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
              )}
            </div>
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
                  `Visual style updated to "${newName}". Storyboard scenes, renders, and subtitles have been invalidated and are ready for regeneration.`
                );
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
