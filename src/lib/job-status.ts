import type { JobOut } from "./types";

export type HeartbeatState = "fresh" | "stale" | "unknown";

export interface JobStatusView {
  label: string;
  operationLabel: string | null;
  operationElapsedSeconds: number | null;
  attemptElapsedSeconds: number | null;
  remainingDeadlineSeconds: number | null;
  retryInSeconds: number | null;
  heartbeat: HeartbeatState;
  heartbeatAgeSeconds: number | null;
  realProgress: { current: number; total: number; label: string } | null;
  failureLabel: string | null;
  retryScheduled: boolean;
  attemptsExhausted: boolean;
  retryDisposition: "scheduled" | "exhausted" | "ineligible" | "not_scheduled" | null;
}

const stageLabels: Record<string, string> = {
  creative: "Creative", video_bible: "Characters & World", storyboard: "Storyboard", images: "Images",
  voiceover: "Voiceover", render: "Render", subtitles: "Subtitles", subtitle: "Subtitles",
  script: "Script", creative_direction: "Creative Direction",
};

const failureLabels: Record<string, string> = {
  timeout: "The operation timed out",
  rate_limited: "The provider rate limited this request",
  configuration: "Provider configuration or authentication needs attention",
  validation: "Generated output failed validation",
  transient_provider: "A temporary provider error occurred",
  permanent: "The operation failed permanently",
  cancelled: "The operation was cancelled",
  lease_lost: "This execution lost its worker lease",
  superseded: "A newer execution replaced this one",
};

export function formatJobDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const remainder = safe % 60;
  return minutes ? `${minutes}m ${String(remainder).padStart(2, "0")}s` : `${safe}s`;
}

export function readableOperationLabel(stage: string, operation: string | null | undefined): string | null {
  if (!operation) return null;
  const name = operation.toLowerCase();
  const stageLabel = stageLabels[stage] ?? stage.replace(/_/g, " ");
  if (name.startsWith("llm.generate_structured")) {
    return stage === "storyboard" ? "Generating the visual storyboard or audio plan" : `Generating ${stageLabel}`;
  }
  const labels: Record<string, string> = {
    stage_handler: `Preparing ${stageLabel}`,
    stage_processing: `Processing ${stageLabel}`,
    "storyboard.checkpoint.read_visual": "Checking for a reusable visual storyboard",
    "storyboard.checkpoint.save_visual": "Saving the validated visual storyboard",
    "storyboard.checkpoint.read_audio_plan": "Checking for a reusable audio plan",
    "storyboard.checkpoint.save_audio_plan": "Saving the validated audio plan",
    "voiceover.align_narration": "Aligning narration timing",
    "render.align_narration": "Aligning narration timing for render",
    "subtitles.align_narration": "Aligning narration for subtitles",
    "render.encode_scenes": "Rendering scenes",
  };
  if (labels[name]) return labels[name];
  if (name.includes("image")) return "Generating or reusing images";
  if (name.includes("voiceover") || name.includes("tts")) return "Generating voiceover";
  if (name.includes("render") || name.includes("ffmpeg")) return "Rendering the video";
  if (name.includes("subtitle") || name.includes("align")) return "Aligning subtitles";
  if (name.includes("audio")) return "Planning or resolving audio";
  return `${stageLabel}: ${operation.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

export function getJobStatusView(job: JobOut, nowMs = Date.now(), observedAtMs = nowMs): JobStatusView {
  const running = job.status === "running";
  const retryTime = job.retry_scheduled_at ? Date.parse(job.retry_scheduled_at) : NaN;
  const retryInSeconds = Number.isFinite(retryTime) ? Math.max(0, Math.ceil((retryTime - nowMs) / 1000)) : null;
  const operationStart = job.operation_started_at ? Date.parse(job.operation_started_at) : NaN;
  const attemptStart = job.attempt_started_at || job.started_at;
  const attemptStartMs = attemptStart ? Date.parse(attemptStart) : NaN;
  const heartbeatMs = job.last_heartbeat_at ? Date.parse(job.last_heartbeat_at) : NaN;
  const leaseMs = job.lease_expires_at ? Date.parse(job.lease_expires_at) : NaN;
  const heartbeatAgeSeconds = Number.isFinite(heartbeatMs)
    ? Math.max(0, Math.floor((nowMs - heartbeatMs) / 1000))
    : job.heartbeat_age_seconds == null ? null : Math.max(0, Math.floor(job.heartbeat_age_seconds + (nowMs - observedAtMs) / 1000));
  const heartbeatWindowSeconds = Number.isFinite(heartbeatMs) && Number.isFinite(leaseMs)
    ? Math.max(0, (leaseMs - heartbeatMs) / 1000)
    : null;
  let heartbeat: HeartbeatState = "unknown";
  if (running && (Number.isFinite(heartbeatMs) || Number.isFinite(leaseMs) || job.heartbeat_age_seconds != null)) {
    heartbeat = job.heartbeat_fresh === true && (!Number.isFinite(leaseMs) || leaseMs > nowMs)
      && (heartbeatAgeSeconds === null || heartbeatWindowSeconds === null || heartbeatAgeSeconds <= heartbeatWindowSeconds) ? "fresh" : "stale";
  }
  const progressCurrent = job.progress_current;
  const progressTotal = job.progress_total;
  const realProgress = Number.isFinite(progressCurrent) && Number.isFinite(progressTotal) && (progressTotal ?? 0) > 0
    ? { current: Math.max(0, progressCurrent ?? 0), total: progressTotal ?? 0, label: job.progress_label || "items" }
    : null;
  const remainingDeadlineSeconds = running && job.remaining_deadline_seconds != null
    ? Math.max(0, job.remaining_deadline_seconds - Math.max(0, (nowMs - observedAtMs) / 1000))
    : null;
  const retryScheduled = job.status === "queued" && retryInSeconds !== null;
  const attemptState = job.attempt_state;
  let label = "Waiting";
  if (running) label = attemptState === "deadline_exceeded" || remainingDeadlineSeconds === 0 ? "Deadline exceeded" : "Running";
  else if (retryScheduled) label = "Retry scheduled";
  else if (job.status === "queued") label = "Waiting";
  else if (job.status === "completed") label = "Completed";
  else if (job.status === "failed" || job.status === "dead_letter") label = "Failed";
  else if (job.status === "cancelled" && (attemptState === "superseded" || job.failure_code === "superseded")) label = "Superseded";
  else if (job.status === "cancelled") label = "Cancelled";
  const code = job.failure_code || job.previous_failure_code;
  const attemptsExhausted = (job.status === "failed" || job.status === "dead_letter") && job.attempts >= job.max_attempts;
  const terminalFailure = job.status === "failed" || job.status === "dead_letter" || job.status === "cancelled";
  const retryDisposition = retryScheduled ? "scheduled"
    : attemptsExhausted ? "exhausted"
    : terminalFailure && ["configuration", "validation", "permanent", "cancelled", "lease_lost", "superseded"].includes(code || "") ? "ineligible"
    : terminalFailure ? "not_scheduled" : null;
  return {
    label,
    operationLabel: running ? readableOperationLabel(job.step_name, job.current_operation) : null,
    operationElapsedSeconds: running && Number.isFinite(operationStart) ? Math.max(0, Math.floor((nowMs - operationStart) / 1000)) : null,
    attemptElapsedSeconds: running && Number.isFinite(attemptStartMs) ? Math.max(0, Math.floor((nowMs - attemptStartMs) / 1000)) : null,
    remainingDeadlineSeconds,
    retryInSeconds,
    heartbeat,
    heartbeatAgeSeconds,
    realProgress,
    failureLabel: code ? (failureLabels[code] ?? code.replace(/_/g, " ")) : null,
    retryScheduled,
    attemptsExhausted,
    retryDisposition,
  };
}
