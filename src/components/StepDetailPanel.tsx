"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type {
  AudioIntention,
  ImageItem,
  JobOut,
  RenderData,
  StepOut,
  StepStatus,
  StoryboardScene,
  VoiceoverItem,
} from "@/lib/types";
import { getPipelineStepLabel, isLegacyCreativeStepName } from "@/lib/types";
import { getNarrationFromSteps } from "@/lib/creative-ui";
import { CreativeReviewPanel } from "./CreativeReviewPanel";
import { ScriptOutputView } from "./ScriptOutputView";
import { CreativeDirectionOutputView } from "./CreativeDirectionOutputView";
import { VideoBibleOutputView } from "./VideoBibleOutputView";
import { StoryboardOutputView } from "./StoryboardOutputView";
import { ImagesOutputView } from "./ImagesOutputView";
import { VoiceoverOutputView } from "./VoiceoverOutputView";
import { RenderOutputView } from "./RenderOutputView";
import { SubtitlesOutputView } from "./SubtitlesOutputView";
import { AudioRegenerationControls } from "./AudioRegenerationControls";
import { CollapsibleJson } from "./CollapsibleJson";
import { JobOperationDetails } from "./JobOperationDetails";
import { RerunModal } from "./RerunModal";
import { StepHistoryModal } from "./StepHistoryModal";
import { evaluateRenderStaleness, parseAndValidateStoryboard } from "@/lib/storyboard";
import { imageInvalidationRegistry } from "@/lib/visual-style-ui";

interface StepDetailPanelProps {
  step: StepOut;
  allSteps: StepOut[];
  isAnyRunning: boolean;
  onRerun: (stepName: string, prompt?: string) => Promise<void>;
  onApprove?: (stepName: string, autoAdvance?: boolean) => Promise<void>;
  onUpdateContent?: (stepName: string, output: Record<string, unknown>, summary?: string) => Promise<void>;
  onRollback?: (stepName: string, version: number) => Promise<void>;
  onTriggerStandardRender?: () => Promise<void>;
  jobs?: JobOut[];
  jobsUpdatedAt?: number;
  jobsPollingFailed?: boolean;
  videoId: string;
  topic?: string;
  visualStyleSnapshot?: Record<string, unknown> | null;
  durationMode?: "auto" | "manual";
  targetDuration?: number | null;
}

function getBadgeStyle(status: StepStatus | string) {
  switch (status) {
    case "done":
      return "bg-emerald-50 text-emerald-700 border-emerald-300";
    case "awaiting_approval":
      return "bg-purple-50 text-purple-700 border-purple-300 font-bold";
    case "running":
      return "bg-blue-50 text-blue-700 border-blue-300 animate-pulse";
    case "failed":
      return "bg-red-50 text-red-700 border-red-300";
    case "stale":
      return "bg-amber-50 text-amber-800 border-amber-300";
    case "pending":
    default:
      return "bg-slate-100 text-slate-600 border-slate-300";
  }
}

export function StepDetailPanel({
  step,
  allSteps,
  isAnyRunning,
  onRerun,
  onApprove,
  onUpdateContent,
  onRollback,
  onTriggerStandardRender,
  jobs = [],
  jobsUpdatedAt,
  jobsPollingFailed = false,
  videoId,
  topic,
  visualStyleSnapshot,
  durationMode,
  targetDuration,
}: StepDetailPanelProps) {
  const [isRerunOpen, setIsRerunOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  // Subscribe reactively to global visual-style image invalidation for this video
  const isRegistryStale = useSyncExternalStore(
    imageInvalidationRegistry.subscribe,
    () => (videoId ? imageInvalidationRegistry.isStale(videoId) : false),
    () => false
  );

  const isRunning = step.status === "running";
  const isStale = step.status === "stale";
  const isFailed = step.status === "failed";
  const isDone = step.status === "done";
  const isPending = step.status === "pending";
  const isAwaitingApproval = step.status === "awaiting_approval";

  const isCreativeDirection = step.name.toLowerCase() === "creative_direction";
  const isScript = step.name.toLowerCase() === "script";
  const isCreative = step.name.toLowerCase() === "creative";
  const isLegacyCreative = isLegacyCreativeStepName(step.name);
  const isVideoBible = step.name.toLowerCase() === "video_bible";
  const isStoryboard = step.name.toLowerCase() === "storyboard";
  const isImages = step.name.toLowerCase() === "images";
  const isVoiceover = step.name.toLowerCase() === "voiceover";
  const isRender = step.name.toLowerCase() === "render";
  const isSubtitles =
    step.name.toLowerCase() === "subtitles" || step.name.toLowerCase() === "subtitle";
  const latestStepJob = jobs.find(
    (j) => j.step_name?.toLowerCase() === step.name.toLowerCase()
  );
  const latestImageEditJob = isImages ? jobs.find((job) => job.step_name === "images" && job.operation_kind === "image_edit") : undefined;
  const activeImageEditJob = latestImageEditJob && ["queued", "running"].includes(latestImageEditJob.status) ? latestImageEditJob : undefined;
  const isMock = Boolean(
    step.output &&
      typeof step.output === "object" &&
      (step.output as Record<string, unknown>).mock === true
  );

  // Extract images step and evaluate image readiness
  const imagesStep = allSteps.find((s) => s.name.toLowerCase() === "images");
  // Images are ready ONLY if imagesStep exists, has status "done", and is NOT in-memory invalidated
  const isImagesReady = Boolean(
    imagesStep &&
    imagesStep.status === "done" &&
    !isRegistryStale
  );
  const isDownstreamVisualStep = isRender || isSubtitles;
  const isBlockedByImages = isDownstreamVisualStep && !isImagesReady;

  // Track previous status to ensure image invalidation is ONLY cleared on an active transition
  // from "running" to "done" (i.e. completing an actual image regeneration run for this video).
  // Mounting the component with an already "done" step must NEVER clear a pending invalidation.
  const prevStatusRef = useRef(step.status);
  const prevVideoIdRef = useRef(videoId);

  useEffect(() => {
    // If videoId switched, reset tracker so a different video's status doesn't trigger clearing
    if (prevVideoIdRef.current !== videoId) {
      prevVideoIdRef.current = videoId;
      prevStatusRef.current = step.status;
      return;
    }

    if (isImages && prevStatusRef.current === "running" && step.status === "done") {
      imageInvalidationRegistry.clearVideoImageInvalidation(videoId);
    }
    prevStatusRef.current = step.status;
  }, [isImages, step.status, videoId]);

  // Tick current time while step is running to compute live duration
  useEffect(() => {
    const hasRetryCountdown = latestStepJob?.status === "queued" && Boolean(latestStepJob.retry_scheduled_at);
    if (!isRunning && !hasRetryCountdown) return;
    const interval = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isRunning, step.started_at, latestStepJob?.status, latestStepJob?.retry_scheduled_at]);

  const elapsedSeconds =
    isRunning && step.started_at
      ? Math.max(0, Math.floor((currentTime - new Date(step.started_at).getTime()) / 1000))
      : 0;

  // Compute N = later completed steps
  const laterDoneCount = allSteps.filter(
    (s) => s.position > step.position && s.status === "done"
  ).length;

  const formatElapsed = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const remainingSec = sec % 60;
    if (mins === 0) return `${sec}s`;
    return `${mins}m ${remainingSec}s`;
  };

  // Extract storyboard scenes if available to enrich images view with narration & shot types
  const storyboardStep = allSteps.find((s) => s.name.toLowerCase() === "storyboard");
  const rawStoryboardOutput = storyboardStep?.output as Record<string, unknown> | undefined;
  const rawStoryboardData = (rawStoryboardOutput?.storyboard || rawStoryboardOutput) as Record<string, unknown> | undefined;
  const rawStoryboardMeta = rawStoryboardOutput?.meta as Record<string, unknown> | undefined;
  const isStoryboardAudioDirectionStale = Boolean(rawStoryboardMeta?.audio_direction_stale);
  const pendingAudioPlanRegen =
    isStoryboard && isRunning
      ? (rawStoryboardOutput?._pending_audio_plan_regeneration as
          | { prompt?: string | null }
          | undefined)
      : undefined;
  const isPendingAudioPlanRegen = Boolean(pendingAudioPlanRegen);
  const isAudioPlanOnlyRun = Boolean(
    isStoryboard && !isRunning && rawStoryboardMeta?.audio_plan_only === true
  );
  const storyboardValidated = storyboardStep?.output
    ? parseAndValidateStoryboard(storyboardStep.output)
    : null;
  const isStoryboardInvalid = Boolean(storyboardValidated && !storyboardValidated.isValid);
  const storyboardScenes = Array.isArray(rawStoryboardData?.scenes)
    ? (rawStoryboardData?.scenes as StoryboardScene[])
    : undefined;

  const scriptNarration = getNarrationFromSteps(allSteps);

  // Extract images step output if available to enrich storyboard beat thumbnails
  const rawImagesOutput = imagesStep?.output as Record<string, unknown> | undefined;
  const imageItems: ImageItem[] | undefined = (() => {
    if (!rawImagesOutput || typeof rawImagesOutput !== "object") return undefined;
    if (
      rawImagesOutput.images &&
      typeof rawImagesOutput.images === "object" &&
      !Array.isArray(rawImagesOutput.images)
    ) {
      const imgObj = rawImagesOutput.images as Record<string, unknown>;
      if (Array.isArray(imgObj.items)) return imgObj.items as ImageItem[];
    }
    if (Array.isArray(rawImagesOutput.items)) return rawImagesOutput.items as ImageItem[];
    if (Array.isArray(rawImagesOutput.images)) return rawImagesOutput.images as ImageItem[];
    return undefined;
  })();
  const subtitlePreviewImage = isImagesReady
    ? imageItems?.find((item) => item.status === "ok" && item.file)
    : undefined;

  // Extract voiceover items to enrich storyboard beats with word-aligned continuous timing
  const voiceoverStep = allSteps.find((s) => s.name.toLowerCase() === "voiceover");
  const rawVoiceoverOutput = voiceoverStep?.output as Record<string, unknown> | undefined;
  const voiceoverItems: VoiceoverItem[] | undefined = (() => {
    if (!rawVoiceoverOutput || typeof rawVoiceoverOutput !== "object") return undefined;
    if (
      rawVoiceoverOutput.voiceover &&
      typeof rawVoiceoverOutput.voiceover === "object" &&
      !Array.isArray(rawVoiceoverOutput.voiceover)
    ) {
      const voObj = rawVoiceoverOutput.voiceover as Record<string, unknown>;
      if (Array.isArray(voObj.items)) return voObj.items as VoiceoverItem[];
    }
    if (Array.isArray(rawVoiceoverOutput.items)) return rawVoiceoverOutput.items as VoiceoverItem[];
    return undefined;
  })();

  // Extract render output to enrich storyboard beats with telemetry
  const renderStep = allSteps.find((s) => s.name.toLowerCase() === "render");
  const rawRenderOutput = renderStep?.output as Record<string, unknown> | undefined;
  const isPendingAudioRemux = Boolean(
    isRender && isRunning && rawRenderOutput?._pending_audio_regeneration
  );
  const isRenderStale = evaluateRenderStaleness({
    renderStep,
    storyboardStep,
    imagesStep,
    voiceoverStep,
    isRender,
    isStale,
  });
  const renderData: RenderData | null = (() => {
    if (!renderStep?.output || typeof renderStep.output !== "object") return null;
    const rawRender = renderStep.output as Record<string, unknown>;
    const renderPayload = (rawRender.render || rawRender) as Record<string, unknown>;
    return renderPayload as unknown as RenderData;
  })();

  return (
    <div
      role="tabpanel"
      id={`panel-${step.name}`}
      aria-labelledby={`tab-${step.name}`}
      className={`rounded-2xl border bg-white shadow-sm overflow-hidden transition-all duration-150 ${
        isRunning
          ? "border-blue-400 ring-2 ring-blue-100"
          : isFailed
          ? "border-red-300"
          : isStale
          ? "border-amber-200"
          : "border-slate-200"
      }`}
    >
      {/* Panel Header */}
      <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 bg-slate-50/50">
        <div className="flex items-center gap-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white font-bold text-sm shadow-xs">
            {step.position}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="text-lg font-bold text-slate-900">{getPipelineStepLabel(step.name)} Stage</h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider border ${getBadgeStyle(
                  step.status
                )}`}
              >
                {step.status.replace(/_/g, " ")}
              </span>
            </div>

            {/* Timestamps & Live Duration */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
              {step.started_at && (
                <span>Started: {new Date(step.started_at).toLocaleTimeString()}</span>
              )}
              {step.finished_at && (
                <span>Finished: {new Date(step.finished_at).toLocaleTimeString()}</span>
              )}
              {isRunning && (
                <span className="font-semibold text-blue-600 flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-blue-600 animate-ping" />
                  Running for {formatElapsed(elapsedSeconds)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action buttons: History & Rerun */}
        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={() => setIsHistoryOpen(true)}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 shadow-2xs transition cursor-pointer flex items-center gap-1.5"
          >
            <span>📜</span>
            <span>History {step.revisions_count ? `(${step.revisions_count})` : ""}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsRerunOpen(true)}
            disabled={isAnyRunning || isPending || isBlockedByImages || isLegacyCreative}
            title={
              isLegacyCreative
                ? "Legacy Script and Creative Direction outputs are read-only after cutover."
                : isBlockedByImages
                ? `Cannot rerun ${step.name}: Scene images must be generated first.`
                : undefined
            }
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 shadow-2xs transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Rerun Step...
          </button>
        </div>
      </div>

      <JobOperationDetails
        job={latestStepJob}
        nowMs={currentTime}
        observedAtMs={jobsUpdatedAt || currentTime}
        pollingFailed={jobsPollingFailed}
        outputMeta={isStoryboard ? rawStoryboardMeta as Record<string, unknown> | undefined : undefined}
      />

      {/* Panel Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {isLegacyCreative && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            This saved legacy output is available for reading and approval. Its Script and Creative Direction
            cannot be changed separately.
          </div>
        )}

        {/* Images Not Ready Alert Banner for Render & Subtitles */}
        {isBlockedByImages && (
          <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-950 flex items-start gap-3 shadow-2xs">
            <span className="text-base text-amber-600 font-bold shrink-0">⚠️</span>
            <div>
              <p className="font-bold text-amber-950">
                Scene Images Not Ready — Rerun Blocked
              </p>
              <p className="mt-0.5 text-amber-900 leading-relaxed">
                {imagesStep?.status === "stale" || isRegistryStale
                  ? `Scene images for this video are outdated or invalidated. You must regenerate the Images step before rerunning ${step.name}.`
                  : imagesStep?.status === "running"
                  ? `Scene images are currently generating. Please wait for the Images step to finish before rerunning ${step.name}.`
                  : imagesStep?.status === "failed"
                  ? `Scene image generation failed. Please fix or rerun the Images step before rerunning ${step.name}.`
                  : `Scene images have not been generated yet. Please complete the Images step before rerunning ${step.name}.`}
              </p>
            </div>
          </div>
        )}
        {/* Awaiting Approval Gatekeeping Banner */}
        {isAwaitingApproval && (
          <div className="rounded-xl bg-purple-50 border border-purple-200 p-4 text-xs text-purple-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-2xs">
            <div className="flex items-start gap-2.5">
              <span className="text-base text-purple-600 font-bold">✋</span>
              <div>
                <span className="font-bold text-purple-950">Awaiting your approval: </span>
                <span>
                  {isCreative
                    ? "Your story is ready to review. Approve it to continue, or use Rerun Step to tell the AI what to change."
                    : isVideoBible
                    ? "Do the people, places and mood look right? Approve to continue, or use Rerun Step to tell the AI what to change."
                    : isStoryboard
                    ? "Read through the scenes. Do the words and pictures match your story? Approve to continue, or use Rerun Step to tell the AI what to change."
                    : isImages
                    ? "Do the images look right? Approve to continue, or use Edit Image on any image you want to change."
                    : isVoiceover
                    ? "Listen to the voice. Does it sound right? Approve to continue. To change the words, rerun the Creative step."
                    : isRender
                    ? "Watch your video. Happy with it? Approve to continue."
                    : isSubtitles
                    ? "Watch the video with subtitles. You can try a different style below. Approve when you are happy with it."
                    : "This step has finished generating and is ready for your review. You can make inline edits below or approve to proceed."}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
              <button
                type="button"
                disabled={
                  approving ||
                  isAnyRunning ||
                  (isStoryboard && (isStoryboardInvalid || isStoryboardAudioDirectionStale))
                }
                title={
                  isStoryboard && isStoryboardAudioDirectionStale
                    ? "Cannot approve storyboard while audio_direction_stale is active."
                    : isStoryboard && isStoryboardInvalid
                    ? "Cannot approve storyboard while validation errors remain."
                    : undefined
                }
                onClick={async () => {
                  setApproving(true);
                  try {
                    await onApprove?.(step.name, false);
                  } finally {
                    setApproving(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-white border border-purple-300 hover:bg-purple-100 text-purple-800 font-semibold text-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Approve Step
              </button>
              <button
                type="button"
                disabled={
                  approving ||
                  isAnyRunning ||
                  (isStoryboard && (isStoryboardInvalid || isStoryboardAudioDirectionStale))
                }
                title={
                  isStoryboard && isStoryboardAudioDirectionStale
                    ? "Cannot approve storyboard while audio_direction_stale is active."
                    : isStoryboard && isStoryboardInvalid
                    ? "Cannot approve storyboard while validation errors remain."
                    : undefined
                }
                onClick={async () => {
                  setApproving(true);
                  try {
                    await onApprove?.(step.name, true);
                  } finally {
                    setApproving(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs transition cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {approving ? "Approving..." : "Approve & Next →"}
              </button>
            </div>
          </div>
        )}
        {/* Stuck Warning: running >= 5 minutes (300 seconds) */}
        {isRunning && elapsedSeconds >= 300 && (
          <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-900 flex items-start gap-3">
            <span className="text-lg">⚠️</span>
            <div>
              <p className="font-bold text-amber-950">Execution may be stuck</p>
              <p className="mt-0.5 text-amber-900">
                This step has been running for {formatElapsed(elapsedSeconds)}. The server may have restarted.
              </p>
            </div>
          </div>
        )}

        {/* Persisted Active Audio Job Banners (Survive Page Refresh) */}
        {isPendingAudioPlanRegen && (
          <div
            className="rounded-xl bg-blue-50 border border-blue-300 p-4 text-xs text-blue-950 flex items-start gap-3"
            data-testid="step-pending-audio-plan-regen-banner"
          >
            <span className="h-2.5 w-2.5 mt-1 rounded-full bg-blue-600 animate-ping shrink-0" />
            <div>
              <p className="font-bold">AI Audio Plan Regeneration in Progress</p>
              <p className="text-blue-900 mt-0.5 leading-relaxed">
                Re-authoring storyboard audio intentions and resolving eligible local library assets.
                Scenes, visual beats, generated images, and voiceover are preserved.
                {pendingAudioPlanRegen?.prompt
                  ? ` Guidance: "${pendingAudioPlanRegen.prompt}"`
                  : ""}
              </p>
            </div>
          </div>
        )}

        {isPendingAudioRemux && (
          <div
            className="rounded-xl bg-indigo-50 border border-indigo-300 p-4 text-xs text-indigo-950 flex items-start gap-3"
            data-testid="step-pending-audio-remux-banner"
          >
            <span className="h-2.5 w-2.5 mt-1 rounded-full bg-indigo-600 animate-ping shrink-0" />
            <div>
              <p className="font-bold">Changing the sound</p>
              <p className="text-indigo-900 mt-0.5 leading-relaxed">
                Your video is getting its new sound. The pictures stay the same.
              </p>
            </div>
          </div>
        )}

        {isAudioPlanOnlyRun && !isStale && !isFailed && (
          <div
            className="rounded-xl bg-violet-50 border border-violet-200 p-3 text-xs text-violet-900"
            data-testid="audio-plan-only-completed-banner"
          >
            <strong>AI Audio Plan Updated:</strong> The latest Storyboard run refreshed only audio
            intentions and asset resolution while keeping scenes, visuals, images, and voiceover intact.
            {isAwaitingApproval
              ? " Review and approve Storyboard when ready to proceed to Render."
              : " Run or remix Render next to hear this updated plan in the final video."}
          </div>
        )}

        {/* Failure Error Alert */}
        {isFailed && step.error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-800">
            <span className="font-bold block mb-1">Execution Failure:</span>
            <p className="font-mono whitespace-pre-wrap">{step.error}</p>
          </div>
        )}

        {/* User Prompt if set */}
        {step.user_prompt && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              Revision Instruction Used
            </span>
            <p className="text-slate-800 italic font-medium">&ldquo;{step.user_prompt}&rdquo;</p>
          </div>
        )}

        {/* Pending Empty State */}
        {isPending && !step.output && (
          <div className="py-14 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
            <div className="text-2xl mb-2 text-slate-400">⏳</div>
            <p className="text-sm font-semibold text-slate-700">Not run yet</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
              This step has not been executed yet. Use the pipeline controls above to advance to this step.
            </p>
          </div>
        )}

        {/* Stale Step Display */}
        {isStale && (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-900 flex items-start gap-3">
              <span className="text-lg">⏳</span>
              <div>
                <p className="font-bold text-amber-950">
                  {isStoryboard && isStoryboardAudioDirectionStale
                    ? "Storyboard Audio Direction Stale (audio_direction_stale)"
                    : "Step Outdated"}
                </p>
                <p className="mt-0.5 text-amber-900">
                  {isStoryboard && isStoryboardAudioDirectionStale
                    ? "Characters & World audio direction changed. Existing images and narration were preserved, while storyboard audio intentions, render, and subtitles require review or regeneration."
                    : "Outdated because an earlier step changed. It will regenerate on the next run."}
                </p>
              </div>
            </div>

            {isRender && step.output && (
              <AudioRegenerationControls
                videoId={videoId}
                steps={allSteps}
                isAudioDirectionStale={isStoryboardAudioDirectionStale}
                isStoryboardInvalid={isStoryboardInvalid}
                onTriggerStandardRender={onTriggerStandardRender}
                compact={true}
              />
            )}

            {step.output ? (
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold">
                  <span>⏳</span> Outdated, will be regenerated
                </div>
                <div
                  className={
                    isStoryboard && isStoryboardAudioDirectionStale
                      ? ""
                      : "opacity-50 pointer-events-none filter grayscale-30"
                  }
                >
                  {isCreative ? (
                    <CreativeReviewPanel
                      output={step.output}
                      isMock={isMock}
                      isStale={true}
                      visualStyleSnapshot={visualStyleSnapshot}
                      durationMode={durationMode}
                      requestedDuration={targetDuration}
                    />
                  ) : isCreativeDirection ? (
                    <CreativeDirectionOutputView
                      output={step.output}
                      isMock={isMock}
                      isStale={true}
                      visualStyleSnapshot={visualStyleSnapshot}
                      durationMode={durationMode}
                      requestedDuration={targetDuration}
                    />
                  ) : isScript ? (
                    <ScriptOutputView output={step.output} />
                  ) : isVideoBible ? (
                    <VideoBibleOutputView
                      output={step.output}
                      isMock={isMock}
                      isStale={true}
                      visualStyleSnapshot={visualStyleSnapshot}
                    />
                  ) : isStoryboard ? (
                    <StoryboardOutputView
                      output={step.output}
                      isMock={isMock}
                      isStale={true}
                      videoId={videoId}
                      scriptNarration={scriptNarration}
                      steps={allSteps}
                      imageItems={imageItems}
                      isImagesStale={imagesStep?.status === "stale"}
                      voiceoverItems={voiceoverItems}
                      renderData={renderData}
                      isRenderStale={isRenderStale}
                      onRequestStoryboardRerun={() => setIsRerunOpen(true)}
                    />
                  ) : isImages ? (
                    <ImagesOutputView
                      videoId={videoId}
                      output={step.output}
                      isMock={isMock}
                      isStale={true}
                      isRunning={isRunning}
                      storyboardScenes={storyboardScenes}
                      activeEditJob={activeImageEditJob}
                      latestEditJob={latestImageEditJob}
                      editsDisabled={Boolean(isAnyRunning && !activeImageEditJob)}
                    />
                  ) : isVoiceover ? (
                    <VoiceoverOutputView
                      videoId={videoId}
                      output={step.output}
                      isMock={isMock}
                      isStale={true}
                      isRunning={isRunning}
                      stepStatus={step.status}
                      finishedAt={step.finished_at}
                      storyboardScenes={storyboardScenes}
                    />
                  ) : isRender ? (
                    <RenderOutputView
                      videoId={videoId}
                      topic={topic}
                      output={step.output}
                      isMock={isMock}
                      isStale={true}
                      isRunning={isRunning}
                      stepStatus={step.status}
                      storyboardScenes={storyboardScenes}
                      voiceoverItems={voiceoverItems}
                    />
                  ) : isSubtitles ? (
                    <SubtitlesOutputView
                      videoId={videoId}
                      previewImage={subtitlePreviewImage}
                      topic={topic}
                      output={step.output}
                      isMock={isMock}
                      isStale={true}
                      isImagesReady={isImagesReady}
                      isRunning={isRunning}
                      stepStatus={step.status}
                    />
                  ) : (
                    <CollapsibleJson data={step.output} mock={isMock} defaultOpen={false} />
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400 italic py-2">
                Previous output was discarded when an earlier step was rerun.
              </div>
            )}
          </div>
        )}

        {/* Standard Output (when not stale and not pending) */}
        {!isStale && !isPending && step.output && (
          <div>
            {isCreative ? (
              <CreativeReviewPanel
                output={step.output}
                isMock={isMock}
                isStale={false}
                visualStyleSnapshot={visualStyleSnapshot}
                durationMode={durationMode}
                requestedDuration={targetDuration}
              />
            ) : isCreativeDirection ? (
              <CreativeDirectionOutputView
                output={step.output}
                isMock={isMock}
                isStale={false}
                visualStyleSnapshot={visualStyleSnapshot}
                durationMode={durationMode}
                requestedDuration={targetDuration}
              />
            ) : isScript ? (
              <ScriptOutputView output={step.output} />
            ) : isVideoBible ? (
              <VideoBibleOutputView
                output={step.output}
                isMock={isMock}
                isStale={false}
                visualStyleSnapshot={visualStyleSnapshot}
              />
            ) : isStoryboard ? (
              <StoryboardOutputView
                output={step.output}
                isMock={isMock}
                isStale={false}
                isSaving={isUpdating}
                videoId={videoId}
                scriptNarration={scriptNarration}
                steps={allSteps}
                imageItems={imageItems}
                isImagesStale={imagesStep?.status === "stale"}
                voiceoverItems={voiceoverItems}
                renderData={renderData}
                isRenderStale={isRenderStale}
                onRequestStoryboardRerun={() => setIsRerunOpen(true)}
                onTriggerStandardRender={onTriggerStandardRender}
                onSave={async (updatedScenes) => {
                  setIsUpdating(true);
                  try {
                    await onUpdateContent?.(
                      step.name,
                      { storyboard: { scenes: updatedScenes } },
                      "Inline storyboard scenes revision"
                    );
                  } finally {
                    setIsUpdating(false);
                  }
                }}
                onSaveAudioIntentions={async (updatedIntentions: AudioIntention[]) => {
                  setIsUpdating(true);
                  try {
                    await onUpdateContent?.(
                      step.name,
                      {
                        storyboard: {
                          scenes: storyboardScenes ?? [],
                          audio_intentions: updatedIntentions,
                        },
                      },
                      "Inline audio intentions revision"
                    );
                  } finally {
                    setIsUpdating(false);
                  }
                }}
              />
            ) : isImages ? (
              <ImagesOutputView
                videoId={videoId}
                output={step.output}
                isMock={isMock}
                isStale={isStale}
                isRunning={isRunning && !activeImageEditJob}
                storyboardScenes={storyboardScenes}
                activeEditJob={activeImageEditJob}
                latestEditJob={latestImageEditJob}
                editsDisabled={Boolean(isAnyRunning && !activeImageEditJob)}
              />
            ) : isVoiceover ? (
              <VoiceoverOutputView
                videoId={videoId}
                output={step.output}
                isMock={isMock}
                isStale={false}
                isRunning={isRunning}
                stepStatus={step.status}
                finishedAt={step.finished_at}
                storyboardScenes={storyboardScenes}
              />
            ) : isRender ? (
              <RenderOutputView
                videoId={videoId}
                topic={topic}
                output={step.output}
                isMock={isMock}
                isStale={isRenderStale}
                isRunning={isRunning}
                stepStatus={step.status}
                renderStep={step}
                storyboardScenes={storyboardScenes}
                voiceoverItems={voiceoverItems}
                allSteps={allSteps}
                isAudioDirectionStale={isStoryboardAudioDirectionStale}
                isStoryboardInvalid={isStoryboardInvalid}
                onTriggerStandardRender={onTriggerStandardRender}
              />
            ) : isSubtitles ? (
              <SubtitlesOutputView
                videoId={videoId}
                previewImage={subtitlePreviewImage}
                topic={topic}
                output={step.output}
                isMock={isMock}
                isStale={false}
                isImagesReady={isImagesReady}
                isRunning={isRunning}
                stepStatus={step.status}
              />
            ) : (
              <CollapsibleJson
                data={step.output}
                mock={isMock}
                defaultOpen={isDone}
                label={`${step.name} payload`}
              />
            )}
          </div>
        )}

        {/* Running without output yet */}
        {isRunning && !step.output && (
          isImages && storyboardScenes && storyboardScenes.length > 0 ? (
            <ImagesOutputView
              videoId={videoId}
              output={{ images: { items: [], complete: false } }}
              isMock={isMock}
              isStale={false}
              isRunning={true}
              storyboardScenes={storyboardScenes}
            />
          ) : isVoiceover && storyboardScenes && storyboardScenes.length > 0 ? (
            <VoiceoverOutputView
              videoId={videoId}
              output={{ voiceover: { items: [], complete: false } }}
              isMock={isMock}
              isStale={false}
              isRunning={true}
              stepStatus={step.status}
              finishedAt={step.finished_at}
              storyboardScenes={storyboardScenes}
            />
          ) : isRender ? (
            <RenderOutputView
              videoId={videoId}
              topic={topic}
              output={{ render: {} }}
              isMock={isMock}
              isStale={false}
              isRunning={true}
              stepStatus={step.status}
            />
          ) : isSubtitles ? (
            <SubtitlesOutputView
              videoId={videoId}
              previewImage={subtitlePreviewImage}
              topic={topic}
              output={{ subtitles: { segments: [] } }}
              isMock={isMock}
              isStale={false}
              isImagesReady={isImagesReady}
              isRunning={true}
              stepStatus={step.status}
            />
          ) : (
            <div className="py-12 text-center rounded-xl border border-blue-100 bg-blue-50/30">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-3 border-blue-200 border-t-blue-600 mb-2" />
              <p className="text-sm font-semibold text-blue-900">Step is running...</p>
              <p className="text-xs text-blue-600 mt-1">Generating output for this step in the background.</p>
            </div>
          )
        )}
      </div>

      {/* Rerun Modal Dialog */}
      <RerunModal
        stepName={step.name}
        laterDoneCount={laterDoneCount}
        isOpen={isRerunOpen}
        onClose={() => setIsRerunOpen(false)}
        onConfirm={async (prompt) => {
          if (isBlockedByImages) return;
          await onRerun(step.name, prompt);
        }}
      />

      {/* History Modal Dialog */}
      <StepHistoryModal
        stepName={step.name}
        videoId={videoId}
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onRollback={async (stepName, ver) => {
          await onRollback?.(stepName, ver);
        }}
        isImagesReady={isImagesReady}
        allowRollback={!isLegacyCreative}
      />
    </div>
  );
}
