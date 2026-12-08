"use client";

import type { JobOut } from "@/lib/types";
import { formatJobDuration, getJobStatusView } from "@/lib/job-status";

interface JobOperationDetailsProps {
  job: JobOut | undefined;
  nowMs: number;
  observedAtMs: number;
  pollingFailed?: boolean;
  outputMeta?: Record<string, unknown>;
}

export function JobOperationDetails({ job, nowMs, observedAtMs, pollingFailed, outputMeta }: JobOperationDetailsProps) {
  if (!job) return pollingFailed ? <div className="border-b border-amber-100 bg-amber-50 px-5 py-2 text-xs text-amber-800" role="status">Job status could not be refreshed. Showing the last available stage information.</div> : null;
  const view = getJobStatusView(job, nowMs, observedAtMs);
  const hasPreviousDiagnostic = Boolean(job.previous_attempt_error || job.previous_failure_code);
  const visualReused = job.status === "completed" && outputMeta?.visual_storyboard_checkpoint_reused === true;
  const audioReused = job.status === "completed" && outputMeta?.audio_plan_checkpoint_reused === true;
  const isTerminal = ["completed", "failed", "dead_letter", "cancelled"].includes(job.status);

  return (
    <section className="border-b border-slate-100 px-5 py-4 sm:px-6" aria-label="Worker operation status" data-testid="job-operation-details">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
        <span className={`rounded-full border px-2 py-0.5 font-semibold ${view.label === "Failed" || view.label === "Deadline exceeded" ? "border-red-200 bg-red-50 text-red-700" : view.label === "Completed" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-blue-200 bg-blue-50 text-blue-700"}`}>{view.label}</span>
        <span>Attempt {job.attempts}/{job.max_attempts}</span>
        {view.operationElapsedSeconds !== null && <span>Operation elapsed {formatJobDuration(view.operationElapsedSeconds)}</span>}
        {view.attemptElapsedSeconds !== null && <span>Attempt elapsed {formatJobDuration(view.attemptElapsedSeconds)}</span>}
        {view.remainingDeadlineSeconds !== null && <span>{view.remainingDeadlineSeconds > 0 ? `${formatJobDuration(view.remainingDeadlineSeconds)} deadline remaining` : "Deadline expired"}</span>}
        {job.status === "running" && view.heartbeat === "fresh" && <span className="text-emerald-700">Worker heartbeat fresh{view.heartbeatAgeSeconds !== null ? ` · ${formatJobDuration(view.heartbeatAgeSeconds)} ago` : ""}</span>}
        {job.status === "running" && view.heartbeat === "stale" && <span className="font-semibold text-amber-700">Worker heartbeat stale{view.heartbeatAgeSeconds !== null ? ` · last seen ${formatJobDuration(view.heartbeatAgeSeconds)} ago` : ""}</span>}
        {job.status === "running" && view.heartbeat === "unknown" && <span className="text-slate-500">Worker heartbeat unavailable</span>}
      </div>
      {view.operationLabel && <p className="mt-2 text-sm font-medium text-slate-800">{view.operationLabel}</p>}
      {view.realProgress && <p className="mt-2 text-xs text-slate-600" data-testid="real-operation-progress">{view.realProgress.label}: {view.realProgress.current} of {view.realProgress.total} completed</p>}
      {view.retryScheduled && <p className="mt-2 text-xs text-blue-800" data-testid="retry-countdown">Retry is scheduled in {formatJobDuration(view.retryInSeconds ?? 0)}. The existing retry policy will resume this job.</p>}
      {isTerminal && job.status !== "completed" && (view.failureLabel || job.error || job.attempt_error) && (
        <div className="mt-3 rounded-lg border border-red-100 bg-red-50/70 p-3 text-xs text-red-900">
          <p><strong>Failure reason:</strong> {view.failureLabel || "Execution ended without a classified failure reason"}</p>
          {view.retryDisposition === "exhausted" ? <p className="mt-1">Automatic attempts exhausted ({job.attempts}/{job.max_attempts}).</p>
            : view.retryDisposition === "ineligible" ? <p className="mt-1">Not eligible for automatic retry under the backend failure classification.</p>
            : view.retryDisposition === "not_scheduled" && job.status !== "cancelled" ? <p className="mt-1">The backend did not schedule another automatic attempt. Use the existing stage rerun action if needed.</p>
            : null}
          {(job.attempt_error || job.error) && <p className="mt-1"><strong>Current attempt:</strong> {job.attempt_error || job.error}</p>}
        </div>
      )}
      {(job.attempt_error || hasPreviousDiagnostic) && !isTerminal && (
        <div className="mt-2 space-y-1 text-xs text-slate-600">
          {job.attempt_error && <p><strong>Current attempt:</strong> {job.attempt_error}</p>}
          {hasPreviousDiagnostic && <details><summary className="cursor-pointer font-semibold">Previous attempt diagnostics</summary><p className="mt-1">{job.previous_attempt_error || (job.previous_failure_code ? job.previous_failure_code.replace(/_/g, " ") : "No previous error text is available.")}</p></details>}
        </div>
      )}
      {(visualReused || audioReused) && (
        <div className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 p-3 text-xs text-emerald-900" data-testid="checkpoint-recovery">
          <p className="font-semibold">Compatible checkpoint reuse reported for this completed Storyboard run.</p>
          {visualReused && <p className="mt-1">Visual storyboard was recovered; its generation was not repeated.</p>}
          {audioReused && <p className="mt-1">Validated audio planning was reused before current asset resolution.</p>}
          <p className="mt-1 text-emerald-800">A new job does not inherit these checkpoints.</p>
        </div>
      )}
      {pollingFailed && <p className="mt-2 text-xs text-amber-700" role="status">Status polling failed; details above may be stale.</p>}
    </section>
  );
}
