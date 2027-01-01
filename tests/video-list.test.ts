import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/lib/api.ts";
import { changeVideoListView, FIRST_PAGE, readVideoListView, videoListQuery } from "../src/lib/video-list.ts";

const read = (query: string) => readVideoListView(new URLSearchParams(query));

test("the normal view keeps the address clean", () => {
  assert.equal(videoListQuery(FIRST_PAGE), "");
  assert.deepEqual(read(""), FIRST_PAGE);
});

test("a view survives being written to the address and read back", () => {
  const view = { page: 3, search: "50% sea & sky", status: "completed", sort: "title" } as const;
  assert.deepEqual(read(videoListQuery(view)), view);
});

test("bad values in the address fall back to the normal view", () => {
  for (const page of ["0", "-1", "1.5", "abc", "", "99999999999"]) assert.equal(read(`page=${page}`).page, 1);
  assert.deepEqual(read("status=nope&sort=nope&q=%20%20"), FIRST_PAGE);
});

test("searching, filtering and sorting start again at page 1", () => {
  const view = { ...FIRST_PAGE, page: 4, search: "sea" };
  assert.deepEqual(changeVideoListView(view, { status: "draft" }), { ...view, page: 1, status: "draft" });
  assert.equal(changeVideoListView(view, { page: 5 }).page, 5);
});

test("the list request asks the backend for only the page being shown", async () => {
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return Response.json({ items: [], total: 0, page: 1, page_count: 1, status_counts: {} });
  }) as typeof fetch;
  try {
    await api.videos.listByChannel("c1");
    await api.videos.listByChannel("c1", { page: 2, search: "deep sea", status: "failed", sort: "oldest" });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.deepEqual(urls, [
    "/api/channels/c1/videos",
    "/api/channels/c1/videos?page=2&q=deep+sea&status=failed&sort=oldest",
  ]);
});
