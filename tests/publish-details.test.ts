import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/lib/api.ts";
import { isQueryAboutVideo } from "../src/lib/delete.ts";
import {
  formatTags,
  getPublishDetailsPollInterval,
  getScriptVersion,
  publishDetailsKey,
} from "../src/lib/publish-details.ts";
import type { PublishDetailsOut } from "../src/lib/types.ts";

const answer = (status: PublishDetailsOut["status"]): PublishDetailsOut => ({
  status,
  error: null,
  can_create: true,
  outdated: false,
  details: null,
});

test("the page asks again only while the AI is writing", () => {
  assert.equal(getPublishDetailsPollInterval(answer("working")), 2000);
  for (const data of [undefined, answer("idle"), answer("failed")]) {
    assert.equal(getPublishDetailsPollInterval(data), false);
  }
});

test("a new script makes the panel ask again, other steps do not", () => {
  const script = { name: "creative", status: "done" as const, finished_at: "1" };
  const render = { name: "render", status: "pending" as const, finished_at: null };
  const version = getScriptVersion([script, render]);
  assert.equal(getScriptVersion([script, { ...render, status: "done", finished_at: "2" }]), version);
  assert.notEqual(getScriptVersion([{ ...script, finished_at: "3" }, render]), version);
  assert.notEqual(getScriptVersion([{ ...script, status: "running" }, render]), version);
  assert.equal(getScriptVersion([]), "");
});

test("tags are copied in the form YouTube accepts", () => {
  assert.equal(formatTags(["mona lisa", "louvre"]), "mona lisa, louvre");
});

test("deleting a video also forgets its publish details", () => {
  assert.equal(isQueryAboutVideo([...publishDetailsKey("v1"), "done:1"], "v1"), true);
});

test("reading never starts the AI, only the create request does", async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${input} ${init?.body ?? ""}`.trim());
    return Response.json(answer("idle"));
  }) as typeof fetch;
  try {
    await api.videos.getPublishDetails("v1");
    await api.videos.createPublishDetails("v1");
    await api.videos.createPublishDetails("v1", "  Shorter titles ");
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.deepEqual(calls, [
    "GET /api/videos/v1/publish-details",
    'POST /api/videos/v1/publish-details {"prompt":null}',
    'POST /api/videos/v1/publish-details {"prompt":"Shorter titles"}',
  ]);
});
