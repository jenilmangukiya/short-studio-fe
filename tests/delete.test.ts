import test from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/react-query";
import { ApiError, formatErrorMessage } from "../src/lib/api.ts";
import {
  deleteChannel,
  deleteVideo,
  describeChannelDeletion,
  forgetDeletedChannel,
  forgetDeletedVideo,
} from "../src/lib/delete.ts";

async function withResponse(response: () => Response, run: (calls: string[]) => Promise<void>) {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${input}`);
    return response();
  }) as typeof fetch;
  try {
    await run(calls);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

const listOf = (...ids: string[]) => ({ total: ids.length, items: ids.map((id) => ({ id })) });

const errorResponse = (status: number, detail: string) =>
  new Response(JSON.stringify({ detail }), { status, headers: { "Content-Type": "application/json" } });

test("deleting a video calls the delete address once", async () => {
  await withResponse(
    () => new Response(null, { status: 204 }),
    async (calls) => {
      await deleteVideo("v1");
      assert.deepEqual(calls, ["DELETE /api/videos/v1"]);
    }
  );
});

test("a video that is already gone counts as deleted", async () => {
  await withResponse(() => errorResponse(404, "Video not found"), () => deleteVideo("v1"));
});

test("a busy video or a failed delete shows the backend's own message", async () => {
  for (const [status, detail] of [
    [409, "This video is being worked on right now. Wait for it to finish, then delete it."],
    [500, "This video could not be fully deleted. Please try again."],
  ] as const) {
    await withResponse(
      () => errorResponse(status, detail),
      async () => {
        await assert.rejects(deleteVideo("v1"), (err) => {
          assert.ok(err instanceof ApiError);
          assert.equal(formatErrorMessage(err), detail);
          return true;
        });
      }
    );
  }
});

test("after deletion the video leaves the list and its cached data is dropped", async () => {
  const client = new QueryClient();
  const videoKeys = [
    ["video", "v1"],
    ["video-jobs", "v1"],
    ["video-audio", "v1", "hash", "v0"],
    ["video-blob", "v1", "captioned", "1"],
    ["video-subtitles", "v1"],
    ["scene-image", "v1", 1],
    ["beat-image", "v1", "beat_1_1"],
  ];
  const keptKeys = [["video", "v2"], ["scene-image", "v2", 1], ["channel", "c1"], ["channels"], ["audio-library", {}]];
  for (const key of [...videoKeys, ...keptKeys]) client.setQueryData(key, "data");
  const listKey = ["channel", "c1", "videos", { page: 2 }];
  client.setQueryData(listKey, listOf("v1", "v2"));

  await forgetDeletedVideo(client, "v1", "c1");

  for (const key of videoKeys) assert.equal(client.getQueryState(key), undefined, String(key));
  for (const key of keptKeys) assert.equal(client.getQueryData(key), "data", String(key));
  assert.deepEqual(client.getQueryData(listKey), listOf("v2"));
  assert.equal(client.getQueryState(listKey)?.isInvalidated, true);
  client.clear();
});

test("a list request already on its way cannot bring the deleted video back", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const listKey = ["channel", "c1", "videos", { page: 2 }];
  client.setQueryData(listKey, listOf("v1", "v2"));
  let answer: (list: ReturnType<typeof listOf>) => void = () => {};
  const oldRequest = client
    .fetchQuery({ queryKey: listKey, queryFn: () => new Promise<ReturnType<typeof listOf>>((resolve) => (answer = resolve)) })
    .catch(() => undefined);

  await forgetDeletedVideo(client, "v1", "c1");
  answer(listOf("v1", "v2"));
  await oldRequest;

  assert.deepEqual(client.getQueryData(listKey), listOf("v2"));
  client.clear();
});

test("deleting a channel calls the delete address, and already gone counts as deleted", async () => {
  await withResponse(
    () => new Response(null, { status: 204 }),
    async (calls) => {
      await deleteChannel("c1");
      assert.deepEqual(calls, ["DELETE /api/channels/c1"]);
    }
  );
  await withResponse(() => errorResponse(404, "Channel not found"), () => deleteChannel("c1"));
});

test("a busy channel or a failed delete shows the backend's own message", async () => {
  for (const [status, detail] of [
    [409, "A video in this channel is being worked on right now. Wait for it to finish, then delete the channel."],
    [500, "This channel could not be fully deleted. Please try again."],
  ] as const) {
    await withResponse(
      () => errorResponse(status, detail),
      () => assert.rejects(deleteChannel("c1"), (err) => formatErrorMessage(err) === detail)
    );
  }
});

test("the channel warning says how many videos go with it", () => {
  assert.equal(describeChannelDeletion(0), "This channel has no videos.");
  assert.equal(describeChannelDeletion(1), "Its 1 video will be deleted too, with all its files.");
  assert.equal(describeChannelDeletion(12), "All 12 videos in it will be deleted too, with all their files.");
  assert.equal(describeChannelDeletion(undefined), "All videos in it will be deleted too, with all their files.");
});

test("after deletion the channel, its videos and their cached data are dropped", async () => {
  const client = new QueryClient();
  client.setQueryData(["channels"], [{ id: "c1" }, { id: "c2" }]);
  client.setQueryData(["channel", "c1", "videos", { page: 1 }], listOf("v0"));
  client.setQueryData(["channel", "c1", "videos", { page: 2 }], listOf("v1"));
  const goneKeys = [["channel", "c1"], ["video", "v1"], ["scene-image", "v1", 1]];
  const keptKeys = [["channel", "c2"], ["channel", "c2", "videos"], ["video", "v2"]];
  for (const key of [...goneKeys, ...keptKeys]) client.setQueryData(key, "data");

  await forgetDeletedChannel(client, "c1");

  for (const key of [...goneKeys, ["channel", "c1", "videos", { page: 1 }], ["channel", "c1", "videos", { page: 2 }]]) assert.equal(client.getQueryState(key), undefined, String(key));
  for (const key of keptKeys) assert.equal(client.getQueryData(key), "data", String(key));
  assert.deepEqual(client.getQueryData(["channels"]), [{ id: "c2" }]);
  client.clear();
});
