import test from "node:test";
import assert from "node:assert/strict";
import {
  getVideoStatusConfig,
  formatRelativeTime,
  formatFullDateTime,
  computeVideoMetrics,
  shouldPollVideoJobs,
} from "../src/lib/video-ui.ts";
import { getCurrentEditingItem, readImageRevisionFields } from "../src/lib/image-revisions.ts";

// ============================================================================
// 1. Status Configuration Tests
// ============================================================================

test("1. getVideoStatusConfig returns correct badge labels, colors, and animation states", () => {
  const completed = getVideoStatusConfig("completed");
  assert.equal(completed.label, "Ready");
  assert.equal(completed.isAnimated, false);
  assert.match(completed.badgeClass, /emerald/);

  const inProgress = getVideoStatusConfig("in_progress");
  assert.equal(inProgress.label, "In Production");
  assert.equal(inProgress.isAnimated, true);
  assert.match(inProgress.badgeClass, /indigo/);

  const failed = getVideoStatusConfig("failed");
  assert.equal(failed.label, "Failed");
  assert.equal(failed.isAnimated, false);
  assert.match(failed.badgeClass, /rose/);

  const draft = getVideoStatusConfig("draft");
  assert.equal(draft.label, "Draft");
  assert.equal(draft.isAnimated, false);
  assert.match(draft.badgeClass, /slate/);
});

// ============================================================================
// 2. Relative & Formatted Time Tests
// ============================================================================

test("2. formatRelativeTime handles recent times, yesterday, and older dates safely", () => {
  const now = new Date();

  // 10 seconds ago
  const secAgo = new Date(now.getTime() - 10 * 1000).toISOString();
  assert.equal(formatRelativeTime(secAgo), "Just now");

  // 15 minutes ago
  const minAgo = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
  assert.equal(formatRelativeTime(minAgo), "15m ago");

  // 3 hours ago
  const hoursAgo = new Date(now.getTime() - 3 * 3600 * 1000).toISOString();
  assert.equal(formatRelativeTime(hoursAgo), "3h ago");

  // Invalid date fallback
  assert.equal(formatRelativeTime("invalid-date-string"), "invalid-date-string");
});

test("3. formatFullDateTime produces valid readable date and time", () => {
  const iso = "2026-11-15T20:34:55.000Z";
  const formatted = formatFullDateTime(iso);
  assert.match(formatted, /2026/);
});

// ============================================================================
// 3. Channel KPI Metric Computation Tests
// ============================================================================

test("4. computeVideoMetrics turns status counts into totals and a completion rate", () => {
  assert.deepEqual(computeVideoMetrics({ completed: 2, in_progress: 1, draft: 1, failed: 1 }), {
    total: 5,
    completed: 2,
    inProgress: 1,
    draft: 1,
    failed: 1,
    completionRate: 40,
  });
});

test("5. computeVideoMetrics handles an empty channel without division by zero", () => {
  for (const counts of [{}, undefined]) {
    const metrics = computeVideoMetrics(counts);
    assert.equal(metrics.total, 0);
    assert.equal(metrics.draft, 0);
    assert.equal(metrics.completionRate, 0);
  }
});

// ============================================================================
// 5. VideoThumbnail Component Source Integrity Verification
// ============================================================================

test("9. VideoThumbnail component source integrity: loads Scene 1 image with fallback", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");

  const thumbnailSource = fs.readFileSync(path.resolve("src/components/VideoThumbnail.tsx"), "utf-8");

  // 1. Uses useAuthenticatedImage hook
  assert.match(thumbnailSource, /useAuthenticatedImage/);

  // 2. Targets sceneIndex 1 (the first generated scene)
  assert.match(thumbnailSource, /sceneIndex:\s*1/);

  // 3. Fallback to default 9:16 silhouette when image not present
  assert.match(thumbnailSource, /9:16/);
  assert.match(thumbnailSource, /🎬/);
});

test("10. VideoGridCard and VideoListRow integrate VideoThumbnail component", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");

  const gridSource = fs.readFileSync(path.resolve("src/components/VideoGridCard.tsx"), "utf-8");
  assert.match(gridSource, /<VideoThumbnail/);
  assert.match(gridSource, /variant="card"/);

  const rowSource = fs.readFileSync(path.resolve("src/components/VideoListRow.tsx"), "utf-8");
  assert.match(rowSource, /<VideoThumbnail/);
  assert.match(rowSource, /variant="row"/);
});

test("11. Video detail header: compact layout, clamped description, and manually toggleable preview", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");

  const pageSource = fs.readFileSync(path.resolve("src/app/videos/[id]/page.tsx"), "utf-8");
  
  // 1. isPreviewExpanded defaults to false (hidden by default)
  assert.match(pageSource, /const \[isPreviewExpanded,\s*setIsPreviewExpanded\]\s*=\s*useState\(false\);/);

  // 2. The description opens from a Details button in the title area, above the steps
  assert.match(pageSource, /const \[isDetailsOpen,\s*setIsDetailsOpen\]\s*=\s*useState\(false\);/);
  assert.ok(pageSource.indexOf('data-testid="video-details"') < pageSource.indexOf('data-testid="what-to-do-now"'));
  assert.ok(pageSource.indexOf("{video.description}") > pageSource.indexOf('data-testid="video-details"'));

  // 3. Watch / Hide button
  assert.match(pageSource, /setIsPreviewExpanded\(\(prev\)\s*=>\s*!prev\)/);
  assert.match(pageSource, /▶ Watch/);

  // 4. The player shows only for a finished video after the user opens it
  assert.match(pageSource, /isVideoReady && isPreviewExpanded/);
});

test("active image edits keep the video jobs query polling after the Images step settles", () => {
  assert.equal(
    shouldPollVideoJobs(false, [{ operation_kind: "image_edit", status: "running" }]),
    true
  );
  assert.equal(
    shouldPollVideoJobs(false, [{ operation_kind: "image_edit", status: "queued" }]),
    true
  );
  assert.equal(
    shouldPollVideoJobs(false, [{ operation_kind: "image_edit", status: "completed" }]),
    false
  );
  assert.equal(shouldPollVideoJobs(true, []), true);
  assert.equal(shouldPollVideoJobs(false, undefined), false);
});

test("image parsing retains revision IDs and history needed for edit and restore", () => {
  const revisionFields = readImageRevisionFields({
    image_revision_id: "current-revision",
    revisions: [{ image_revision_id: "old-revision", file: "old.png", saved_at: "2026-12-18T00:00:00Z" }],
    edit_history: [{ request_id: "edit-1", feedback: "Make the cup white", image_revision_id: "current-revision" }],
    reused_dependents: ["beat_2_3"],
  });

  assert.equal(revisionFields.image_revision_id, "current-revision");
  assert.deepEqual(revisionFields.revisions, [{ image_revision_id: "old-revision", file: "old.png", saved_at: "2026-12-18T00:00:00Z" }]);
  assert.equal(revisionFields.edit_history?.[0].feedback, "Make the cup white");
  assert.deepEqual(revisionFields.reused_dependents, ["beat_2_3"]);
});

test("open edit dialog follows the latest item revision after the scene card refreshes", () => {
  const previouslySelected = { beat_id: "beat_2_2", file: "old.png", image_revision_id: "revision-old" };
  const refreshedItem = { beat_id: "beat_2_2", file: "white-cup.png", image_revision_id: "revision-new" };

  assert.equal(getCurrentEditingItem([refreshedItem], previouslySelected), refreshedItem);
});


