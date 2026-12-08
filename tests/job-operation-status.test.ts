import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getJobStatusView, readableOperationLabel } from "../src/lib/job-status.ts";
import type { JobOut } from "../src/lib/types.ts";

const now = Date.parse("2026-12-08T00:00:00Z");

function makeJob(overrides: Partial<JobOut> = {}): JobOut {
  return {
    id: "job-1", video_id: "video-1", step_name: "storyboard", status: "running", run_all: false,
    attempts: 1, max_attempts: 3, scheduled_at: new Date(now).toISOString(), started_at: new Date(now - 60_000).toISOString(),
    finished_at: null, worker_id: "worker-1", error: null, ...overrides,
  };
}

test("maps internal operations to readable labels across all seven stages", () => {
  const stages = ["creative", "video_bible", "storyboard", "images", "voiceover", "render", "subtitles"];
  for (const stage of stages) {
    assert.ok(readableOperationLabel(stage, "llm.generate_structured.Output"));
  }
  assert.equal(readableOperationLabel("storyboard", "storyboard.checkpoint.save_visual"), "Saving the validated visual storyboard");
});

test("shows only measurable backend counts and never invents LLM percentages", () => {
  const imageJob = makeJob({ progress_current: 8, progress_total: 20, progress_label: "images generated" });
  assert.deepEqual(getJobStatusView(imageJob, now).realProgress, { current: 8, total: 20, label: "images generated" });
  const llmJob = makeJob({ current_operation: "llm.generate_structured.StoryboardLLMOutput", progress_current: null, progress_total: null });
  assert.equal(getJobStatusView(llmJob, now).realProgress, null);
});

test("computes retry countdown and uses heartbeat lease freshness", () => {
  const retry = makeJob({
    status: "queued", attempt_state: "retry_scheduled", retry_scheduled_at: new Date(now + 45_000).toISOString(),
  });
  assert.equal(getJobStatusView(retry, now).label, "Retry scheduled");
  assert.equal(getJobStatusView(retry, now).retryInSeconds, 45);

  const fresh = makeJob({
    heartbeat_fresh: true, last_heartbeat_at: new Date(now - 5_000).toISOString(),
    lease_expires_at: new Date(now + 55_000).toISOString(),
  });
  assert.equal(getJobStatusView(fresh, now).heartbeat, "fresh");
  assert.equal(getJobStatusView(makeJob({
    heartbeat_fresh: true, last_heartbeat_at: new Date(now - 70_000).toISOString(),
    lease_expires_at: new Date(now + 110_000).toISOString(),
  }), now).heartbeat, "fresh");
  const stale = makeJob({
    heartbeat_fresh: true, last_heartbeat_at: new Date(now - 70_000).toISOString(),
    lease_expires_at: new Date(now - 10_000).toISOString(),
  });
  assert.equal(getJobStatusView(stale, now).heartbeat, "stale");
  assert.equal(getJobStatusView(makeJob(), now).heartbeat, "unknown");
  assert.equal(getJobStatusView(makeJob({ status: "running", heartbeat_fresh: false }), now).heartbeat, "unknown");
});

test("handles deadlines, terminal failures, exhausted retries, and old jobs without metadata", () => {
  const deadline = makeJob({ remaining_deadline_seconds: 5, operation_started_at: new Date(now - 30_000).toISOString() });
  const deadlineView = getJobStatusView(deadline, now + 6_000, now);
  assert.equal(deadlineView.label, "Deadline exceeded");
  assert.equal(deadlineView.operationElapsedSeconds, 36);
  assert.equal(deadlineView.remainingDeadlineSeconds, 0);

  const failed = makeJob({ status: "dead_letter", attempts: 3, max_attempts: 3, failure_code: "timeout", attempt_error: "provider timeout" });
  const failedView = getJobStatusView(failed, now);
  assert.equal(failedView.label, "Failed");
  assert.equal(failedView.failureLabel, "The operation timed out");
  assert.equal(failedView.attemptsExhausted, true);
  assert.equal(failedView.retryDisposition, "exhausted");
  assert.equal(getJobStatusView(makeJob({ status: "failed", failure_code: "configuration" }), now).retryDisposition, "ineligible");

  assert.equal(getJobStatusView(makeJob({ status: "completed" }), now).label, "Completed");
  assert.equal(getJobStatusView(makeJob({ status: "cancelled", attempt_state: "superseded" }), now).label, "Superseded");
  const historical = makeJob({ status: "failed", attempt_state: undefined, failure_code: undefined, heartbeat_fresh: undefined });
  assert.equal(getJobStatusView(historical, now).label, "Failed");
  assert.equal(getJobStatusView(historical, now).heartbeat, "unknown");
});

test("checkpoint messages require completed-run metadata; polling failures are explicit", () => {
  const source = readFileSync(new URL("../src/components/JobOperationDetails.tsx", import.meta.url), "utf8");
  assert.match(source, /job\.status === "completed" && outputMeta\?\.visual_storyboard_checkpoint_reused === true/);
  assert.match(source, /audio_plan_checkpoint_reused === true/);
  assert.match(source, /Status polling failed; details above may be stale/);
  assert.match(source, /Previous attempt diagnostics/);
  assert.doesNotMatch(source, /progress.*%/);
});
